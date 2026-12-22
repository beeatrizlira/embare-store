import { createHash, timingSafeEqual } from 'node:crypto';
import { Money } from '../../domain/money';
import type { PaymentSnapshot } from '../../domain/payment-reconciliation';
import {
  InvalidWebhookTokenError,
  PaymentProviderRejectedError,
  PaymentProviderUnavailableError,
  type CheckoutCustomer,
  type CheckoutRequest,
  type CreatedCheckout,
  type PaymentGateway,
  type PaymentNotice,
} from '../../application/ports';
import { asaasRequest, type AsaasEnvironment, type AsaasHttpConfig } from './asaas-http';

const CREATE_TIMEOUT_MS = 10_000;
const SNAPSHOT_TIMEOUT_MS = 5_000;
const PIX_MINUTES_TO_EXPIRE = 30;
const CARD_MINUTES_TO_EXPIRE = 1440;
const MAX_INSTALLMENTS = 6;

export interface AsaasGatewayConfig {
  apiKey: string;
  environment: AsaasEnvironment;
  webhookToken: string;
  storePublicUrl: string;
  fetch?: typeof fetch;
}

const SIGNALS: Record<string, PaymentNotice['signal']> = {
  CHECKOUT_PAID: 'paid',
  CHECKOUT_EXPIRED: 'closed',
  CHECKOUT_CANCELED: 'closed',
  PAYMENT_REFUNDED: 'refund',
  PAYMENT_PARTIALLY_REFUNDED: 'refund',
};

const CAPTURED_STATUSES = new Set([
  'CONFIRMED',
  'RECEIVED',
  'RECEIVED_IN_CASH',
  'REFUNDED',
  'REFUND_REQUESTED',
  'REFUND_IN_PROGRESS',
  'CHARGEBACK_REQUESTED',
  'CHARGEBACK_DISPUTE',
  'AWAITING_CHARGEBACK_REVERSAL',
]);

type JsonObject = Record<string, unknown>;

interface AsaasRefund {
  status?: unknown;
  value?: unknown;
}

interface AsaasPayment {
  id?: unknown;
  status?: unknown;
  value?: unknown;
  deleted?: unknown;
  refunds?: AsaasRefund[] | null;
}

interface AsaasInstallment {
  id?: unknown;
  deleted?: unknown;
}

interface AsaasList {
  hasMore?: unknown;
  data?: unknown;
}

function uniqueById(payments: AsaasPayment[]): AsaasPayment[] {
  const seen = new Set<unknown>();
  return payments.filter((payment) => {
    if (payment.id === undefined) return true;
    if (seen.has(payment.id)) return false;
    seen.add(payment.id);
    return true;
  });
}

const digits = (value: string) => value.replace(/\D/g, '');

const sha256 = (value: string) => createHash('sha256').update(value).digest();

function objectOf(value: unknown): JsonObject | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonObject) : null;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

function positiveInteger(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value);
  return /^[1-9]\d*$/.test(text) ? Number(text) : null;
}

const reais = (value: unknown) => Money.fromReais(Number(value));

function refundedOf(payment: AsaasPayment): Money {
  if (payment.status === 'REFUNDED') return reais(payment.value);
  return (payment.refunds ?? [])
    .filter((refund) => refund.status === 'DONE')
    .reduce((sum, refund) => sum.plus(reais(refund.value)), Money.zero());
}

function customerData(customer: CheckoutCustomer) {
  return {
    name: customer.name,
    cpfCnpj: digits(customer.cpf),
    email: customer.email,
    phone: digits(customer.phone),
    postalCode: digits(customer.zipcode),
    address: customer.street,
    addressNumber: customer.number,
    complement: customer.complement,
    province: customer.neighborhood,
  };
}

export class AsaasPaymentGateway implements PaymentGateway {
  private readonly http: AsaasHttpConfig;
  private readonly storeUrl: string;

  constructor(private readonly config: AsaasGatewayConfig) {
    this.http = { apiKey: config.apiKey, environment: config.environment, fetch: config.fetch };
    this.storeUrl = config.storePublicUrl.replace(/\/+$/, '');
  }

  async createCheckout(input: CheckoutRequest): Promise<CreatedCheckout> {
    const returnUrl = `${this.storeUrl}/checkout/sucesso?pedido=${encodeURIComponent(input.publicToken)}`;
    const method =
      input.method === 'pix'
        ? { billingTypes: ['PIX'], chargeTypes: ['DETACHED'], minutesToExpire: PIX_MINUTES_TO_EXPIRE }
        : {
            billingTypes: ['CREDIT_CARD'],
            chargeTypes: ['DETACHED', 'INSTALLMENT'],
            installment: { maxInstallmentCount: MAX_INSTALLMENTS },
            minutesToExpire: CARD_MINUTES_TO_EXPIRE,
          };

    const created = await asaasRequest<{ id?: unknown; link?: unknown }>(this.http, {
      method: 'POST',
      path: '/checkouts',
      timeoutMs: CREATE_TIMEOUT_MS,
      body: {
        ...method,
        externalReference: String(input.orderId),
        callback: { successUrl: returnUrl, expiredUrl: returnUrl, cancelUrl: `${this.storeUrl}/carrinho` },
        items: input.lines.map((line) => ({ name: line.name, quantity: 1, value: line.amount.toReais() })),
        customerData: customerData(input.customer),
      },
    });

    if (typeof created?.id !== 'string' || !created.id || typeof created.link !== 'string' || !created.link) {
      throw new PaymentProviderUnavailableError('Asaas POST /checkouts: resposta sem id ou link.');
    }
    return { checkoutId: created.id, url: created.link };
  }

  parseNotice(body: unknown, token: string | undefined): PaymentNotice {
    if (typeof token !== 'string' || !timingSafeEqual(sha256(token), sha256(this.config.webhookToken))) {
      throw new InvalidWebhookTokenError();
    }

    const notice = objectOf(body);
    if (!notice || typeof notice.event !== 'string') return { signal: 'ignored', checkoutId: null, orderId: null };

    const checkout = objectOf(notice.checkout);
    const payment = objectOf(notice.payment);
    return {
      signal: SIGNALS[notice.event] ?? 'ignored',
      checkoutId: nonEmptyString(checkout?.id) ?? nonEmptyString(payment?.checkoutSession),
      orderId: positiveInteger(checkout?.externalReference) ?? positiveInteger(payment?.externalReference),
    };
  }

  async fetchPaymentSnapshot(checkoutId: string): Promise<PaymentSnapshot> {
    const session = encodeURIComponent(checkoutId);
    const [detached, installments] = await Promise.all([
      this.listAll<AsaasPayment>(`/payments?checkoutSession=${session}&limit=100`),
      this.listAll<AsaasInstallment>(`/installments?checkoutSession=${session}&limit=100`),
    ]);
    const parcels = await Promise.all(
      installments
        .filter((installment) => installment.deleted !== true && typeof installment.id === 'string')
        .map((installment) =>
          this.listAll<AsaasPayment>(`/payments?installment=${encodeURIComponent(String(installment.id))}&limit=100`),
        ),
    );

    const payments = uniqueById([...detached, ...parcels.flat()]).filter((payment) => payment.deleted !== true);
    return {
      captured: payments
        .filter((payment) => CAPTURED_STATUSES.has(String(payment.status)))
        .reduce((sum, payment) => sum.plus(reais(payment.value)), Money.zero()),
      refunded: payments.reduce((sum, payment) => sum.plus(refundedOf(payment)), Money.zero()),
    };
  }

  private async listAll<T>(path: string): Promise<T[]> {
    let list: AsaasList;
    try {
      list = await asaasRequest<AsaasList>(this.http, { method: 'GET', path, timeoutMs: SNAPSHOT_TIMEOUT_MS });
    } catch (error) {
      if (error instanceof PaymentProviderRejectedError) throw new PaymentProviderUnavailableError(error.message);
      throw error;
    }

    if (list?.hasMore === true || !Array.isArray(list?.data)) {
      throw new PaymentProviderUnavailableError(`Asaas GET ${path.split('?')[0]}: lista incompleta.`);
    }
    return list.data as T[];
  }
}
