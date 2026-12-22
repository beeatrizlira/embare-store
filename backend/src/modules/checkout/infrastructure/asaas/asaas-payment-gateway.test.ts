import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PaymentProviderUnavailableError, type CheckoutRequest, type SessionLine } from '../../application/ports';
import { Money } from '../../domain/money';
import type { PaymentMethod } from '../../domain/payment-method';
import { calculateOrderTotals, discountedLines } from '../../domain/pricing';
import { AsaasPaymentGateway } from './asaas-payment-gateway';

const STORE_URL = 'https://loja.example.com';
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
    webhookToken: 'w'.repeat(32),
    storePublicUrl: STORE_URL,
    fetch: fetchImpl,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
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
