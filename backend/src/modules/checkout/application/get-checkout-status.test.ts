import { beforeEach, describe, expect, it } from 'vitest';
import { CheckoutNotFoundError } from '../domain/errors';
import { Money } from '../domain/money';
import { GetCheckoutStatus } from './get-checkout-status';
import { InMemoryOrderRepository } from './testing/fakes';

let orders: InMemoryOrderRepository;
let useCase: GetCheckoutStatus;

beforeEach(() => {
  orders = new InMemoryOrderRepository();
  useCase = new GetCheckoutStatus({ orders });
});

const TOKEN = 'Ab3_-xYz0123456789_-AB';

describe('GetCheckoutStatus', () => {
  it('ASA-23: devolve so numero, status, status do pagamento, forma de pagamento e total', async () => {
    orders.seed({
      orderNumber: 'PED-20261216-ABC123',
      publicToken: TOKEN,
      status: 'paid',
      paymentStatus: 'paid',
      paymentMethod: 'pix',
      total: Money.fromCents(18_600),
      items: [{ productId: 10, productVariantId: null, quantity: 1, productName: 'Anel' }],
    });

    const status = await useCase.execute(TOKEN);

    expect(status).toStrictEqual({
      orderNumber: 'PED-20261216-ABC123',
      status: 'paid',
      paymentStatus: 'paid',
      paymentMethod: 'pix',
      total: 186,
    });
  });

  it.each([
    '',
    TOKEN.slice(1),
    `${TOKEN}a`,
    'Ab3_-xYz0123456789_+AB',
    'Ab3_-xYz0123456789_/AB',
    'Ab3_-xYz0123456789_=AB',
    undefined,
    42,
  ])('ASA-22: token %s fora do formato e nao encontrado', async (token) => {
    orders.seed({ publicToken: String(token), items: [] });

    await expect(useCase.execute(token)).rejects.toThrow(new CheckoutNotFoundError());
  });

  it('ASA-22: token no formato certo sem pedido e nao encontrado', async () => {
    orders.seed({ publicToken: TOKEN, items: [] });

    await expect(useCase.execute('Zz9_-xYz0123456789_-AB')).rejects.toThrow(new CheckoutNotFoundError());
  });
});
