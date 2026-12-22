import { createHash, timingSafeEqual } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  InvalidWebhookTokenError,
  PaymentProviderUnavailableError,
  type CheckoutRequest,
  type SessionLine,
} from '../../application/ports';
import { Money } from '../../domain/money';
import type { PaymentMethod } from '../../domain/payment-method';
import { calculateOrderTotals, discountedLines } from '../../domain/pricing';
import { AsaasPaymentGateway } from './asaas-payment-gateway';

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>();
  return { ...actual, timingSafeEqual: vi.fn(actual.timingSafeEqual) };
});

const STORE_URL = 'https://loja.example.com';
const WEBHOOK_TOKEN = 'token-do-webhook-com-32-caracteres!';
const TOKEN = 'abc_DEF-123ghiJKL456mn';

interface Call {
  url: string;
  init: RequestInit;
}

let calls: Call[];
let nextResponse: () => Response;
let gateway: AsaasPaymentGateway;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  calls = [];
  nextResponse = () => json(200, { id: 'chk_123', link: 'https://sandbox.asaas.com/checkoutSession/show?id=chk_123' });
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    return nextResponse();
  }) as typeof fetch;
  gateway = new AsaasPaymentGateway({
    apiKey: '$aact_test',
    environment: 'sandbox',
    webhookToken: WEBHOOK_TOKEN,
    storePublicUrl: STORE_URL,
    fetch: fetchImpl,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(timingSafeEqual).mockClear();
});

const sentBody = () => JSON.parse(String(calls[0].init.body)) as Record<string, any>;

const request = (overrides: Partial<CheckoutRequest> = {}): CheckoutRequest => ({
  orderId: 5,
  publicToken: TOKEN,
  method: 'pix',
  lines: [
    { name: 'Anel', amount: Money.fromCents(8_550) },
    { name: 'Frete - Correios PAC', amount: Money.fromCents(1_500) },
  ],
  customer: {
    name: 'Maria Silva',
    cpf: '123.456.789-09',
    email: 'maria@teste.local',
    phone: '(11) 98765-4321',
    zipcode: '01310-100',
    street: 'Avenida Paulista',
    number: '1000',
    complement: 'Apto 12',
    neighborhood: 'Bela Vista',
  },
  ...overrides,
});

function linesFor(method: PaymentMethod) {
  const products = [Money.fromCents(3_333), Money.fromCents(3_333), Money.fromCents(3_334)];
  const shipping = Money.fromCents(1_999);
  const totals = calculateOrderTotals({ lines: products, couponDiscount: Money.fromCents(1_001), shipping, method });
  const amounts = discountedLines(products, totals.couponDiscount.plus(totals.pixDiscount));
  const lines: SessionLine[] = [
    ...amounts.map((amount, index) => ({ name: `Joia ${index + 1}`, amount })),
    { name: 'Frete', amount: shipping },
  ];
  return { totals, lines };
}

const sumOfItemsInCents = () =>
  (sentBody().items as Array<{ value: number; quantity: number }>).reduce(
    (sum, item) => sum + Math.round(item.value * 100) * item.quantity,
    0,
  );

describe('createCheckout', () => {
  it('ASA-01: Pix cria checkout com PIX, DETACHED, 30 min e sem parcelamento', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    await gateway.createCheckout(request({ method: 'pix' }));

    expect(calls[0].url).toBe('https://api-sandbox.asaas.com/v3/checkouts');
    expect(calls[0].init.method).toBe('POST');
    expect(timeout).toHaveBeenCalledWith(10_000);
    const body = sentBody();
    expect(body.billingTypes).toEqual(['PIX']);
    expect(body.chargeTypes).toEqual(['DETACHED']);
    expect(body.minutesToExpire).toBe(30);
    expect(body).not.toHaveProperty('installment');
  });

  it('ASA-07: cartão cria checkout com CREDIT_CARD, DETACHED e INSTALLMENT, até 6x e 1440 min', async () => {
    await gateway.createCheckout(request({ method: 'card' }));

    const body = sentBody();
    expect(body.billingTypes).toEqual(['CREDIT_CARD']);
    expect(body.chargeTypes).toEqual(['DETACHED', 'INSTALLMENT']);
    expect(body.installment).toEqual({ maxInstallmentCount: 6 });
    expect(body.minutesToExpire).toBe(1440);
  });

  it('ASA-02: no Pix a soma dos itens é o total com cupom, desconto Pix e rateio de centavos', async () => {
    const { totals, lines } = linesFor('pix');
    expect(totals.pixDiscount.cents).toBeGreaterThan(0);

    await gateway.createCheckout(request({ method: 'pix', lines }));

    expect(sumOfItemsInCents()).toBe(totals.total.cents);
    expect(sentBody().items).toEqual(
      lines.map((line) => ({ name: line.name, quantity: 1, value: line.amount.cents / 100 })),
    );
  });

  it('ASA-08: no cartão a soma dos itens é o total sem desconto Pix', async () => {
    const { totals, lines } = linesFor('card');
    expect(totals.pixDiscount.cents).toBe(0);

    await gateway.createCheckout(request({ method: 'card', lines }));

    expect(sumOfItemsInCents()).toBe(totals.total.cents);
  });

  it('ASA-20: externalReference é o id do pedido e as URLs de retorno levam o token', async () => {
    await gateway.createCheckout(request());

    const body = sentBody();
    expect(body.externalReference).toBe('5');
    expect(body.callback).toEqual({
      successUrl: `${STORE_URL}/checkout/sucesso?pedido=${TOKEN}`,
      expiredUrl: `${STORE_URL}/checkout/sucesso?pedido=${TOKEN}`,
      cancelUrl: `${STORE_URL}/carrinho`,
    });
  });

  it('ASA-20: STORE_PUBLIC_URL com barra no final não gera barra dupla nas URLs de retorno', async () => {
    const withSlash = new AsaasPaymentGateway({
      apiKey: '$aact_test',
      environment: 'sandbox',
      webhookToken: WEBHOOK_TOKEN,
      storePublicUrl: `${STORE_URL}/`,
      fetch: (async (input: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(input), init: init ?? {} });
        return nextResponse();
      }) as typeof fetch,
    });

    await withSlash.createCheckout(request());

    expect(sentBody().callback).toEqual({
      successUrl: `${STORE_URL}/checkout/sucesso?pedido=${TOKEN}`,
      expiredUrl: `${STORE_URL}/checkout/sucesso?pedido=${TOKEN}`,
      cancelUrl: `${STORE_URL}/carrinho`,
    });
  });

  it('envia customerData com CPF, telefone e CEP só com dígitos', async () => {
    await gateway.createCheckout(request());

    expect(sentBody().customerData).toEqual({
      name: 'Maria Silva',
      cpfCnpj: '12345678909',
      email: 'maria@teste.local',
      phone: '11987654321',
      postalCode: '01310100',
      address: 'Avenida Paulista',
      addressNumber: '1000',
      complement: 'Apto 12',
      province: 'Bela Vista',
    });
  });

  it('ASA-03: devolve o id e o link do checkout criado', async () => {
    const created = await gateway.createCheckout(request());

    expect(created).toEqual({
      checkoutId: 'chk_123',
      url: 'https://sandbox.asaas.com/checkoutSession/show?id=chk_123',
    });
  });

  it.each([
    ['sem id', { link: 'https://sandbox.asaas.com/c' }],
    ['sem link', { id: 'chk_123' }],
  ])('resposta %s lança PaymentProviderUnavailableError', async (_label, response) => {
    nextResponse = () => json(200, response);

    await expect(gateway.createCheckout(request())).rejects.toBeInstanceOf(PaymentProviderUnavailableError);
  });
});

describe('parseNotice', () => {
  const checkoutEvent = (event: string) => ({
    id: 'evt_1',
    event,
    checkout: { id: 'chk_123', status: 'PAID', externalReference: '5' },
  });

  it.each([
    ['ausente', undefined],
    ['vazio', ''],
    ['de tamanho diferente', 'curto'],
    ['errado com o mesmo tamanho', 'x'.repeat(WEBHOOK_TOKEN.length)],
  ])('ASA-11: token %s lança InvalidWebhookTokenError', (_label, token) => {
    expect(() => gateway.parseNotice(checkoutEvent('CHECKOUT_PAID'), token)).toThrow(InvalidWebhookTokenError);
  });

  it('ASA-12: compara o token com timingSafeEqual sobre o SHA-256 dos dois valores', () => {
    const sha256 = (value: string) => createHash('sha256').update(value).digest();

    expect(() => gateway.parseNotice(checkoutEvent('CHECKOUT_PAID'), 'y'.repeat(WEBHOOK_TOKEN.length))).toThrow(
      InvalidWebhookTokenError,
    );

    expect(vi.mocked(timingSafeEqual)).toHaveBeenCalledTimes(1);
    const [received, expected] = vi.mocked(timingSafeEqual).mock.calls[0] as [Buffer, Buffer];
    expect(received.equals(sha256('y'.repeat(WEBHOOK_TOKEN.length)))).toBe(true);
    expect(expected.equals(sha256(WEBHOOK_TOKEN))).toBe(true);
  });

  it.each([
    ['CHECKOUT_PAID', 'paid'],
    ['CHECKOUT_EXPIRED', 'closed'],
    ['CHECKOUT_CANCELED', 'closed'],
    ['PAYMENT_REFUNDED', 'refund'],
    ['PAYMENT_PARTIALLY_REFUNDED', 'refund'],
    ['PAYMENT_RECEIVED', 'ignored'],
    ['CHECKOUT_CREATED', 'ignored'],
  ])('ASA-16: evento %s vira sinal %s', (event, signal) => {
    expect(gateway.parseNotice({ event }, WEBHOOK_TOKEN).signal).toBe(signal);
  });

  it('evento de checkout: checkoutId de checkout.id e orderId de checkout.externalReference', () => {
    expect(gateway.parseNotice(checkoutEvent('CHECKOUT_PAID'), WEBHOOK_TOKEN)).toEqual({
      signal: 'paid',
      checkoutId: 'chk_123',
      orderId: 5,
    });
  });

  it('evento de cobrança: checkoutId de payment.checkoutSession e orderId de payment.externalReference', () => {
    const body = {
      event: 'PAYMENT_PARTIALLY_REFUNDED',
      payment: { id: 'pay_1', checkoutSession: 'chk_456', externalReference: '12', status: 'RECEIVED' },
    };

    expect(gateway.parseNotice(body, WEBHOOK_TOKEN)).toEqual({ signal: 'refund', checkoutId: 'chk_456', orderId: 12 });
  });

  it.each(['abc', '0', '-3', '2.5', '', null])('externalReference %j não vira orderId', (externalReference) => {
    const body = { event: 'CHECKOUT_PAID', checkout: { id: 'chk_123', externalReference } };

    expect(gateway.parseNotice(body, WEBHOOK_TOKEN)).toEqual({ signal: 'paid', checkoutId: 'chk_123', orderId: null });
  });

  it.each([null, 'texto', 42, [], {}, { event: 5 }, { checkout: { id: 'chk_123' } }])(
    'ASA-16: corpo malformado %j vira ignored sem exceção',
    (body) => {
      expect(gateway.parseNotice(body, WEBHOOK_TOKEN)).toEqual({ signal: 'ignored', checkoutId: null, orderId: null });
    },
  );
});

describe('fetchPaymentSnapshot', () => {
  const BASE = 'https://api-sandbox.asaas.com/v3';
  const CPF = '529.982.247-25';
  const payment = (status: string, value: number, extra: Record<string, unknown> = {}) => ({
    id: `pay_${Math.random()}`,
    checkoutSession: 'chk_123',
    status,
    value,
    deleted: false,
    refunds: null,
    ...extra,
  });
  const customer = (id: string, extra: Record<string, unknown> = {}) => ({ object: 'customer', id, deleted: false, ...extra });
  const list = (data: unknown[], hasMore = false) => () => json(200, { object: 'list', hasMore, data });

  let detached: () => Response;
  let customers: () => Response;
  let byCustomer: Record<string, () => Response>;

  beforeEach(() => {
    detached = list([]);
    customers = list([]);
    byCustomer = {};
    nextResponse = () => {
      const url = new URL(calls[calls.length - 1].url);
      if (url.pathname.endsWith('/customers')) return customers();
      const customerId = url.searchParams.get('customer');
      if (customerId !== null) return (byCustomer[customerId] ?? list([]))();
      return detached();
    };
  });

  const cents = async (cpf: string | null = CPF) => {
    const snapshot = await gateway.fetchPaymentSnapshot('chk_123', cpf);
    return { captured: snapshot.captured.cents, refunded: snapshot.refunded.cents };
  };
  const urls = () => calls.map((call) => call.url).sort();

  it('ASA-13: consulta as cobranças avulsas do checkout e os clientes com o CPF do pedido, com timeout de 5 s', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    await gateway.fetchPaymentSnapshot('chk_123', CPF);

    expect(urls()).toEqual([
      `${BASE}/customers?cpfCnpj=52998224725&limit=100&offset=0`,
      `${BASE}/payments?checkoutSession=chk_123&limit=100&offset=0`,
    ]);
    expect(calls.every((call) => call.init.method === 'GET')).toBe(true);
    expect(timeout).toHaveBeenCalledTimes(2);
    expect(timeout).toHaveBeenNthCalledWith(1, 5_000);
    expect(timeout).toHaveBeenNthCalledWith(2, 5_000);
  });

  it('ASA-13: consulta as cobranças de cada cliente com o CPF do pedido', async () => {
    customers = list([customer('cus_1'), customer('cus/2 ç')]);

    await gateway.fetchPaymentSnapshot('chk_123', CPF);

    expect(urls()).toEqual([
      `${BASE}/customers?cpfCnpj=52998224725&limit=100&offset=0`,
      `${BASE}/payments?checkoutSession=chk_123&limit=100&offset=0`,
      `${BASE}/payments?customer=${encodeURIComponent('cus/2 ç')}&limit=100&offset=0`,
      `${BASE}/payments?customer=cus_1&limit=100&offset=0`,
    ]);
  });

  it('pedido sem CPF consulta só as cobranças avulsas', async () => {
    detached = list([payment('RECEIVED', 90.85)]);

    expect(await cents(null)).toEqual({ captured: 9_085, refunded: 0 });
    expect(urls()).toEqual([`${BASE}/payments?checkoutSession=chk_123&limit=100&offset=0`]);
  });

  it('codifica o checkoutId na query', async () => {
    await gateway.fetchPaymentSnapshot('chk/1&limit=1 ç', null);

    expect(new URL(calls[0].url).searchParams.get('checkoutSession')).toBe('chk/1&limit=1 ç');
    expect(new URL(calls[0].url).searchParams.get('limit')).toBe('100');
  });

  it('ASA-09: cartão em 6x soma as 6 parcelas do checkout que estão no cliente do CPF', async () => {
    customers = list([customer('cus_1')]);
    byCustomer.cus_1 = list([...Array.from({ length: 5 }, () => payment('CONFIRMED', 28.35)), payment('CONFIRMED', 28.39)]);

    expect(await cents()).toEqual({ captured: 17_014, refunded: 0 });
  });

  it('ASA-13: cobranças de outro checkout com o mesmo CPF não contam', async () => {
    customers = list([customer('cus_1'), customer('cus_2')]);
    byCustomer.cus_1 = list(Array.from({ length: 6 }, () => payment('CONFIRMED', 27.12, { checkoutSession: 'chk_outro' })));
    byCustomer.cus_2 = list([payment('RECEIVED', 97.86, { checkoutSession: 'chk_mais_um' })]);

    expect(await cents()).toEqual({ captured: 0, refunded: 0 });
  });

  it('ASA-13: cobrança avulsa de outro checkout não conta, mesmo que a API devolva', async () => {
    detached = list([payment('RECEIVED', 50, { checkoutSession: 'chk_outro' }), payment('RECEIVED', 10, { checkoutSession: null })]);

    expect(await cents()).toEqual({ captured: 0, refunded: 0 });
  });

  it('cobrança que aparece como avulsa e no cliente conta uma vez só', async () => {
    const pix = payment('RECEIVED', 50);
    detached = list([pix]);
    customers = list([customer('cus_1')]);
    byCustomer.cus_1 = list([pix]);

    expect(await cents()).toEqual({ captured: 5_000, refunded: 0 });
  });

  it('cliente apagado não é consultado', async () => {
    customers = list([customer('cus_1', { deleted: true })]);
    byCustomer.cus_1 = list([payment('CONFIRMED', 50)]);

    expect(await cents()).toEqual({ captured: 0, refunded: 0 });
    expect(calls.some((call) => call.url.includes('customer=cus_1'))).toBe(false);
  });

  it('lista com hasMore true é lida na página seguinte por offset', async () => {
    customers = list([customer('cus_1')]);
    byCustomer.cus_1 = () => {
      const offset = new URL(calls[calls.length - 1].url).searchParams.get('offset');
      return offset === '0'
        ? json(200, { object: 'list', hasMore: true, data: [payment('CONFIRMED', 28.35)] })
        : json(200, { object: 'list', hasMore: false, data: [payment('CONFIRMED', 28.39)] });
    };

    expect(await cents()).toEqual({ captured: 5_674, refunded: 0 });
    expect(calls.some((call) => call.url === `${BASE}/payments?customer=cus_1&limit=100&offset=100`)).toBe(true);
  });

  it('ASA-04: Pix RECEIVED soma o valor', async () => {
    detached = list([payment('RECEIVED', 90.85)]);

    expect(await cents()).toEqual({ captured: 9_085, refunded: 0 });
  });

  it.each([
    'RECEIVED_IN_CASH',
    'REFUND_REQUESTED',
    'REFUND_IN_PROGRESS',
    'CHARGEBACK_REQUESTED',
    'CHARGEBACK_DISPUTE',
    'AWAITING_CHARGEBACK_REVERSAL',
  ])('cobrança %s conta como cobrada', async (status) => {
    detached = list([payment(status, 10)]);

    expect(await cents()).toEqual({ captured: 1_000, refunded: 0 });
  });

  it('ASA-14: PENDING, OVERDUE, AWAITING_RISK_ANALYSIS e cobrança apagada não contam', async () => {
    detached = list([payment('PENDING', 10), payment('RECEIVED', 40, { deleted: true })]);
    customers = list([customer('cus_1')]);
    byCustomer.cus_1 = list([
      payment('PENDING', 10),
      payment('OVERDUE', 20),
      payment('AWAITING_RISK_ANALYSIS', 30),
      payment('CONFIRMED', 40, { deleted: true }),
    ]);

    expect(await cents()).toEqual({ captured: 0, refunded: 0 });
  });

  it('ASA-27: REFUNDED soma o valor no cobrado e no estornado, sem somar refunds[] de novo', async () => {
    detached = list([payment('REFUNDED', 50, { refunds: [{ status: 'DONE', value: 50 }] }), payment('REFUNDED', 25.5)]);

    expect(await cents()).toEqual({ captured: 7_550, refunded: 7_550 });
  });

  it('ASA-27: parcelas REFUNDED somam no cobrado e no estornado', async () => {
    customers = list([customer('cus_1')]);
    byCustomer.cus_1 = list([payment('REFUNDED', 28.35), payment('REFUNDED', 28.39)]);

    expect(await cents()).toEqual({ captured: 5_674, refunded: 5_674 });
  });

  it('ASA-28: nas demais cobranças só soma refunds[] DONE; AWAITING_CRITICAL_ACTION_AUTHORIZATION não conta', async () => {
    detached = list([
      payment('RECEIVED', 170.14, {
        refunds: [
          { status: 'DONE', value: 20 },
          { status: 'AWAITING_CRITICAL_ACTION_AUTHORIZATION', value: 30 },
          { status: 'DONE', value: 0.15 },
        ],
      }),
    ]);

    expect(await cents()).toEqual({ captured: 17_014, refunded: 2_015 });
  });

  const failsWith = async () =>
    expect(gateway.fetchPaymentSnapshot('chk_123', CPF)).rejects.toBeInstanceOf(PaymentProviderUnavailableError);

  it('ASA-17: mais de 10 páginas lança PaymentProviderUnavailableError', async () => {
    detached = list([payment('RECEIVED', 10)], true);
    await failsWith();
    expect(calls.filter((call) => call.url.includes('checkoutSession='))).toHaveLength(10);
  });

  it.each([400, 401, 503])('ASA-17: erro HTTP %i nas cobranças avulsas lança PaymentProviderUnavailableError', async (status) => {
    detached = () => json(status, {});
    await failsWith();
  });

  it.each([400, 401, 503])('ASA-17: erro HTTP %i nos clientes lança PaymentProviderUnavailableError', async (status) => {
    customers = () => json(status, {});
    await failsWith();
  });

  it.each([400, 401, 503])('ASA-17: erro HTTP %i nas cobranças do cliente lança PaymentProviderUnavailableError', async (status) => {
    customers = list([customer('cus_1')]);
    byCustomer.cus_1 = () => json(status, {});
    await failsWith();
  });

  it.each(['avulsas', 'clientes', 'cobranças do cliente'])(
    'ASA-17: resposta sem a lista (%s) lança PaymentProviderUnavailableError',
    async (which) => {
      const noList = () => json(200, { object: 'list', hasMore: false });
      if (which === 'avulsas') detached = noList;
      if (which === 'clientes') customers = noList;
      if (which === 'cobranças do cliente') {
        customers = list([customer('cus_1')]);
        byCustomer.cus_1 = noList;
      }
      await failsWith();
    },
  );
});
