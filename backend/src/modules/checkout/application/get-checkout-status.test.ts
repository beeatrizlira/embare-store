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

describe('GetCheckoutStatus', () => {
  it('PAY-25: devolve so numero, status, status do pagamento, forma de pagamento e total', async () => {
    orders.seed({
      orderNumber: 'PED-20261216-ABC123',
      sessionId: 'cs_test_a1B2c3',
      status: 'paid',
      paymentStatus: 'paid',
      paymentMethod: 'pix',
      total: Money.fromCents(18_600),
      items: [{ productId: 10, productVariantId: null, quantity: 1, productName: 'Anel' }],
    });

    const status = await useCase.execute('cs_test_a1B2c3');

    expect(status).toStrictEqual({
      orderNumber: 'PED-20261216-ABC123',
      status: 'paid',
      paymentStatus: 'paid',
      paymentMethod: 'pix',
      total: 186,
    });
  });

  it('aceita sessao de producao', async () => {
    orders.seed({ sessionId: 'cs_live_Z9', items: [] });

    await expect(useCase.execute('cs_live_Z9')).resolves.toMatchObject({ status: 'pending_payment' });
  });

  it.each(['', 'abc', 'cs_prod_123', 'cs_test_', 'cs_test_abc/../x', `cs_test_${'a'.repeat(201)}`, undefined, 42])(
    'PAY-23: id de sessao %s fora do formato e nao encontrado',
    async (sessionId) => {
      orders.seed({ sessionId: String(sessionId), items: [] });

      await expect(useCase.execute(sessionId)).rejects.toThrow(new CheckoutNotFoundError());
    },
  );

  it('PAY-23: sessao no formato certo sem pedido e nao encontrada', async () => {
    await expect(useCase.execute('cs_test_inexistente')).rejects.toThrow(CheckoutNotFoundError);
  });
});
