import Stripe from 'stripe';
import { beforeEach, describe, expect, it } from 'vitest';
import { Money } from '../../domain/money';
import { InvalidWebhookSignatureError, type SessionRequest } from '../../application/ports';
import {
  ensureStripeSessionIdInSuccessUrl,
  StripePaymentGateway,
  type StripeClient,
} from './stripe-payment-gateway';

const WEBHOOK_SECRET = 'whsec_unit_test';
const NOW = new Date('2026-12-16T12:00:00.000Z');
const NOW_SECONDS = Math.floor(NOW.getTime() / 1000);
const realStripe = new Stripe('sk_test_dummy');

let created: Stripe.Checkout.SessionCreateParams[];
let sessionResponse: { id: string; url: string | null; payment_intent: string | null };
let gateway: StripePaymentGateway;

beforeEach(() => {
  created = [];
  sessionResponse = { id: 'cs_test_123', url: 'https://checkout.stripe.com/c/pay/cs_test_123', payment_intent: null };
  const client: StripeClient = {
    checkout: {
      sessions: {
        create: async (params) => {
          created.push(params);
          return sessionResponse;
        },
      },
    },
    webhooks: realStripe.webhooks,
  };
  gateway = new StripePaymentGateway(
    client,
    {
      successUrl: 'https://loja.test/checkout/sucesso',
      cancelUrl: 'https://loja.test/carrinho',
      webhookSecret: WEBHOOK_SECRET,
    },
    () => NOW,
  );
});

const request = (overrides: Partial<SessionRequest> = {}): SessionRequest => ({
  orderId: 5,
  method: 'pix',
  customerEmail: 'cliente@teste.local',
  lines: [
    { name: 'Anel', amount: Money.fromCents(8_550), imageUrl: 'https://cdn.test/anel.jpg' },
    { name: 'Frete - Correios PAC', amount: Money.fromCents(1_500) },
  ],
  ...overrides,
});

describe('createSession com Pix', () => {
  it('PAY-06: aceita somente Pix', async () => {
    await gateway.createSession(request());

    expect(created[0].payment_method_types).toEqual(['pix']);
  });

  it('PAY-07: QR valido por 1800 s e sessao expirando em 1860 s', async () => {
    await gateway.createSession(request());

    expect(created[0].payment_method_options).toEqual({ pix: { expires_after_seconds: 1800 } });
    expect(created[0].expires_at).toBe(NOW_SECONDS + 1860);
  });
});

describe('createSession com cartao', () => {
  it('PAY-15: aceita somente cartao com parcelamento habilitado', async () => {
    await gateway.createSession(request({ method: 'card' }));

    expect(created[0].payment_method_types).toEqual(['card']);
    expect(created[0].payment_method_options).toEqual({ card: { installments: { enabled: true } } });
  });

  it('nao define expiracao propria para cartao', async () => {
    await gateway.createSession(request({ method: 'card' }));

    expect(created[0].expires_at).toBeUndefined();
  });
});

describe('createSession: campos comuns', () => {
  it('monta pagamento em BRL com uma linha por item, metadata e URLs', async () => {
    await gateway.createSession(request());

    expect(created[0]).toMatchObject({
      mode: 'payment',
      customer_email: 'cliente@teste.local',
      client_reference_id: '5',
      success_url: 'https://loja.test/checkout/sucesso?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://loja.test/carrinho',
      metadata: { orderId: '5' },
      payment_intent_data: { metadata: { orderId: '5' } },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'brl',
            unit_amount: 8_550,
            product_data: { name: 'Anel', images: ['https://cdn.test/anel.jpg'] },
          },
        },
        {
          quantity: 1,
          price_data: { currency: 'brl', unit_amount: 1_500, product_data: { name: 'Frete - Correios PAC' } },
        },
      ],
    });
  });

  it('devolve id, URL e payment intent da sessao', async () => {
    sessionResponse = { ...sessionResponse, payment_intent: 'pi_9' };

    await expect(gateway.createSession(request())).resolves.toEqual({
      sessionId: 'cs_test_123',
      url: 'https://checkout.stripe.com/c/pay/cs_test_123',
      paymentIntentId: 'pi_9',
    });
  });

  it('falha quando o Stripe nao devolve URL de pagamento', async () => {
    sessionResponse = { ...sessionResponse, url: null };

    await expect(gateway.createSession(request())).rejects.toThrow('Stripe nao retornou a URL de pagamento.');
  });
});

describe('ensureStripeSessionIdInSuccessUrl', () => {
  it('acrescenta o session_id com & quando a URL ja tem query', () => {
    expect(ensureStripeSessionIdInSuccessUrl('https://loja.test/ok?x=1')).toBe(
      'https://loja.test/ok?x=1&session_id={CHECKOUT_SESSION_ID}',
    );
  });

  it('mantem a URL que ja tem o marcador', () => {
    const url = 'https://loja.test/ok?sid={CHECKOUT_SESSION_ID}';
    expect(ensureStripeSessionIdInSuccessUrl(url)).toBe(url);
  });
});

function signed(type: string, object: Record<string, unknown>) {
  const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object } });
  const signature = realStripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  return { payload, signature };
}

function parse(type: string, object: Record<string, unknown>) {
  const { payload, signature } = signed(type, object);
  return gateway.parseWebhook(payload, signature);
}

const session = (extra: Record<string, unknown> = {}) => ({
  id: 'cs_test_123',
  object: 'checkout.session',
  metadata: { orderId: '5' },
  payment_intent: 'pi_9',
  customer: 'cus_1',
  payment_method_types: ['pix'],
  ...extra,
});

describe('parseWebhook', () => {
  it('sessao concluida e paga vira paid com as referencias do Stripe', () => {
    expect(parse('checkout.session.completed', session({ payment_status: 'paid' }))).toEqual({
      type: 'paid',
      refs: {
        orderId: 5,
        sessionId: 'cs_test_123',
        paymentIntentId: 'pi_9',
        customerId: 'cus_1',
        paymentMethod: 'pix',
      },
    });
  });

  it('PAY-10: sessao concluida sem pagamento vira pending', () => {
    expect(parse('checkout.session.completed', session({ payment_status: 'unpaid' })).type).toBe('pending');
  });

  it('PAY-12: pagamento assincrono confirmado vira paid', () => {
    expect(parse('checkout.session.async_payment_succeeded', session({ payment_status: 'paid' })).type).toBe('paid');
  });

  it('PAY-13: pagamento assincrono recusado vira failed', () => {
    expect(parse('checkout.session.async_payment_failed', session({ payment_status: 'unpaid' })).type).toBe('failed');
  });

  it('falha do payment intent vira failed com o id do intent', () => {
    expect(
      parse('payment_intent.payment_failed', { id: 'pi_9', object: 'payment_intent', metadata: { orderId: '5' } }),
    ).toEqual({ type: 'failed', refs: { orderId: 5, paymentIntentId: 'pi_9' } });
  });

  it('PAY-14: sessao expirada vira expired', () => {
    expect(parse('checkout.session.expired', session({ payment_status: 'unpaid' })).type).toBe('expired');
  });

  it('usa client_reference_id quando a sessao nao tem metadata', () => {
    expect(
      parse('checkout.session.expired', session({ metadata: {}, client_reference_id: '8' })).refs.orderId,
    ).toBe(8);
  });

  it('reembolso total vira refunded', () => {
    expect(
      parse('charge.refunded', { id: 'ch_1', object: 'charge', refunded: true, payment_intent: 'pi_9' }),
    ).toEqual({ type: 'refunded', refs: { paymentIntentId: 'pi_9' } });
  });

  it('reembolso parcial vira partially_refunded', () => {
    expect(
      parse('charge.refunded', { id: 'ch_1', object: 'charge', refunded: false, payment_intent: 'pi_9' }).type,
    ).toBe('partially_refunded');
  });

  it('evento desconhecido vira ignored', () => {
    expect(parse('customer.created', { id: 'cus_1', object: 'customer' }).type).toBe('ignored');
  });

  it('assinatura invalida lanca InvalidWebhookSignatureError', () => {
    const { payload } = signed('checkout.session.completed', session({ payment_status: 'paid' }));

    expect(() => gateway.parseWebhook(payload, 't=1,v1=assinatura-falsa')).toThrow(InvalidWebhookSignatureError);
  });

  it('corpo alterado depois de assinado lanca InvalidWebhookSignatureError', () => {
    const { signature } = signed('checkout.session.completed', session({ payment_status: 'paid' }));
    const tampered = JSON.stringify({ type: 'checkout.session.completed', data: { object: session({ payment_status: 'paid', metadata: { orderId: '6' } }) } });

    expect(() => gateway.parseWebhook(tampered, signature)).toThrow(InvalidWebhookSignatureError);
  });
});
