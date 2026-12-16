import type Stripe from 'stripe';
import type { PaymentEventType } from '../../domain/payment-transitions';
import {
  InvalidWebhookSignatureError,
  type CreatedSession,
  type PaymentEvent,
  type PaymentGateway,
  type PaymentRefs,
  type SessionRequest,
} from '../../application/ports';

export const PIX_QR_EXPIRES_AFTER_SECONDS = 1800;
export const PIX_SESSION_EXPIRES_AFTER_SECONDS = 1860;

export interface StripeClient {
  checkout: {
    sessions: {
      create(params: Stripe.Checkout.SessionCreateParams): Promise<{
        id: string;
        url: string | null;
        payment_intent: string | { id: string } | null;
      }>;
    };
  };
  webhooks: {
    constructEvent(payload: string | Buffer, header: string, secret: string): { type: string; data: { object: unknown } };
  };
}

export interface StripeGatewayConfig {
  successUrl: string;
  cancelUrl: string;
  webhookSecret: string;
}

type StripeObject = Record<string, unknown>;

export function ensureStripeSessionIdInSuccessUrl(value: string): string {
  if (value.includes('{CHECKOUT_SESSION_ID}')) return value;
  const separator = value.includes('?') ? '&' : '?';
  return `${value}${separator}session_id={CHECKOUT_SESSION_ID}`;
}

function idOf(value: unknown): string | undefined {
  if (typeof value === 'string' && value) return value;
  if (value && typeof value === 'object') {
    const id = (value as { id?: unknown }).id;
    if (typeof id === 'string' && id) return id;
  }
  return undefined;
}

function positiveInteger(value: unknown): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function compact(refs: PaymentRefs): PaymentRefs {
  return Object.fromEntries(Object.entries(refs).filter(([, value]) => value !== undefined)) as PaymentRefs;
}

function refsOf(type: string, object: StripeObject): PaymentRefs {
  const isSession = type.startsWith('checkout.session.');
  const isPaymentIntent = type.startsWith('payment_intent.');
  const metadata = (object.metadata ?? {}) as StripeObject;
  const methods = object.payment_method_types;

  return compact({
    orderId: positiveInteger(metadata.orderId ?? (isSession ? object.client_reference_id : undefined)),
    sessionId: isSession ? idOf(object) : undefined,
    paymentIntentId: isPaymentIntent ? idOf(object) : idOf(object.payment_intent),
    customerId: idOf(object.customer),
    paymentMethod: Array.isArray(methods) && typeof methods[0] === 'string' ? methods[0] : undefined,
  });
}

function eventTypeOf(type: string, object: StripeObject): PaymentEventType {
  switch (type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      return object.payment_status === 'paid' ? 'paid' : 'pending';
    case 'checkout.session.async_payment_failed':
    case 'payment_intent.payment_failed':
      return 'failed';
    case 'checkout.session.expired':
      return 'expired';
    case 'charge.refunded':
      return object.refunded === true ? 'refunded' : 'partially_refunded';
    default:
      return 'ignored';
  }
}

export class StripePaymentGateway implements PaymentGateway {
  constructor(
    private readonly stripe: StripeClient,
    private readonly config: StripeGatewayConfig,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async createSession(input: SessionRequest): Promise<CreatedSession> {
    const metadata = { orderId: String(input.orderId) };
    const params: Stripe.Checkout.SessionCreateParams = {
      mode: 'payment',
      customer_email: input.customerEmail,
      client_reference_id: String(input.orderId),
      success_url: ensureStripeSessionIdInSuccessUrl(this.config.successUrl),
      cancel_url: this.config.cancelUrl,
      payment_method_types: [input.method],
      line_items: input.lines.map((line) => ({
        quantity: 1,
        price_data: {
          currency: 'brl',
          unit_amount: line.amount.cents,
          product_data: { name: line.name, ...(line.imageUrl ? { images: [line.imageUrl] } : {}) },
        },
      })),
      metadata,
      payment_intent_data: { metadata },
      ...(input.method === 'pix'
        ? {
            payment_method_options: { pix: { expires_after_seconds: PIX_QR_EXPIRES_AFTER_SECONDS } },
            expires_at: Math.floor(this.now().getTime() / 1000) + PIX_SESSION_EXPIRES_AFTER_SECONDS,
          }
        : { payment_method_options: { card: { installments: { enabled: true } } } }),
    };

    const session = await this.stripe.checkout.sessions.create(params);
    if (!session.url) throw new Error('Stripe nao retornou a URL de pagamento.');

    return { sessionId: session.id, url: session.url, paymentIntentId: idOf(session.payment_intent) ?? null };
  }

  parseWebhook(rawBody: Buffer | string, signature: string): PaymentEvent {
    let event: { type: string; data: { object: unknown } };
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, this.config.webhookSecret);
    } catch {
      throw new InvalidWebhookSignatureError();
    }

    const object = (event.data?.object ?? {}) as StripeObject;
    return { type: eventTypeOf(event.type, object), refs: refsOf(event.type, object) };
  }
}
