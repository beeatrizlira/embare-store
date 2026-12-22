import {
  PaymentProviderUnavailableError,
  type CheckoutCustomer,
  type CheckoutRequest,
  type CreatedCheckout,
} from '../../application/ports';
import { asaasRequest, type AsaasEnvironment, type AsaasHttpConfig } from './asaas-http';

const CREATE_TIMEOUT_MS = 10_000;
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

const digits = (value: string) => value.replace(/\D/g, '');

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

export class AsaasPaymentGateway {
  private readonly http: AsaasHttpConfig;

  constructor(private readonly config: AsaasGatewayConfig) {
    this.http = { apiKey: config.apiKey, environment: config.environment, fetch: config.fetch };
  }

  async createCheckout(input: CheckoutRequest): Promise<CreatedCheckout> {
    const returnUrl = `${this.config.storePublicUrl}/checkout/sucesso?pedido=${encodeURIComponent(input.publicToken)}`;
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
        callback: { successUrl: returnUrl, expiredUrl: returnUrl, cancelUrl: `${this.config.storePublicUrl}/carrinho` },
        items: input.lines.map((line) => ({ name: line.name, quantity: 1, value: line.amount.toReais() })),
        customerData: customerData(input.customer),
      },
    });

    if (typeof created?.id !== 'string' || !created.id || typeof created.link !== 'string' || !created.link) {
      throw new PaymentProviderUnavailableError('Asaas POST /checkouts: resposta sem id ou link.');
    }
    return { checkoutId: created.id, url: created.link };
  }
}
