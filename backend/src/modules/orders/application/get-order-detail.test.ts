import { beforeEach, describe, expect, it } from 'vitest';
import { OrderNotFoundError } from '../domain/errors';
import { GetOrderDetail } from './get-order-detail';
import { InMemoryAdminOrderRepository, RECIPIENT } from './testing/fakes';

let orders: InMemoryAdminOrderRepository;
let useCase: GetOrderDetail;

beforeEach(() => {
  orders = new InMemoryAdminOrderRepository();
  useCase = new GetOrderDetail({ orders });
});

describe('GetOrderDetail', () => {
  it('PED-12: responde todos os campos do detalhe com os valores do pedido', async () => {
    const order = orders.seed({
      status: 'shipped',
      paymentStatus: 'paid',
      paymentMethod: 'pix',
      createdAt: '2026-12-01T12:00:00.000Z',
      paidAt: '2026-12-01T12:05:00.000Z',
      canceledAt: null,
      trackingCode: 'BR123456789BR',
      labelUrl: 'https://melhorenvio.test/etiqueta.pdf',
    });

    const detail = await useCase.execute(order.id);

    expect(detail).toEqual({
      id: order.id,
      orderNumber: order.orderNumber,
      status: 'shipped',
      paymentStatus: 'paid',
      paymentMethod: 'pix',
      customer: { name: 'Maria Silva', email: 'maria@exemplo.com' },
      dates: { createdAt: '2026-12-01T12:00:00.000Z', paidAt: '2026-12-01T12:05:00.000Z', canceledAt: null },
      items: [{ productName: 'Anel Lua', variantDescription: 'Prata / 16', quantity: 2, unitPrice: 100, lineTotal: 200 }],
      totals: { subtotal: 200, couponCode: 'BEMVINDA', couponDiscount: 20, pixDiscount: 9, shipping: 15, total: 186 },
      shipping: {
        service: 'PAC',
        carrier: 'Correios',
        deadlineDays: 5,
        trackingCode: 'BR123456789BR',
        labelUrl: 'https://melhorenvio.test/etiqueta.pdf',
      },
      addressLines: ['Maria Silva', 'Rua das Flores, 123 - Apto 45', 'Centro - São Paulo/SP', 'CEP 01001-000'],
      review: { needed: false, reason: null, reviewedAt: null, reviewedBy: null },
      actions: ['deliver'],
    });
  });

  it('PED-14: pedido inexistente lança "Pedido não encontrado."', async () => {
    await expect(useCase.execute(999)).rejects.toThrow(new OrderNotFoundError());
    await expect(useCase.execute(999)).rejects.toThrow('Pedido não encontrado.');
  });

  it('PED-15: o detalhe não contém token público, CPF, telefone, id do checkout nem id do carrinho', async () => {
    const order = orders.seed({ cartId: 'cart-uuid-secreto' });
    Object.assign(orders.byId(order.id), { publicToken: 'token-publico-secreto', paymentCheckoutId: 'chk_secreto' });

    const serialized = JSON.stringify(await useCase.execute(order.id));

    for (const forbidden of ['token-publico-secreto', 'chk_secreto', 'cart-uuid-secreto', RECIPIENT.cpf, RECIPIENT.phone]) {
      expect(serialized).not.toContain(forbidden);
    }
    expect(serialized).not.toMatch(/publicToken|paymentCheckoutId|cartId|cpf|phone/);
  });

  it('PED-16: pedido em revisão traz o motivo das notas', async () => {
    const order = orders.seed({ needsReview: true, notes: '[2026-12-01T12:05:00.000Z] Valor pago diferente do total do pedido.' });

    const detail = await useCase.execute(order.id);

    expect(detail.review).toEqual({
      needed: true,
      reason: '[2026-12-01T12:05:00.000Z] Valor pago diferente do total do pedido.',
      reviewedAt: null,
      reviewedBy: null,
    });
  });

  it('PED-16: notas vazias viram motivo null', async () => {
    const order = orders.seed({ needsReview: true, notes: '   ' });

    expect((await useCase.execute(order.id)).review.reason).toBeNull();
  });

  it('PED-17: pedido revisado traz data e nome de quem revisou', async () => {
    const order = orders.seed({ reviewedAt: '2026-12-02T09:00:00.000Z', reviewedBy: 'Beatriz Lira' });

    const detail = await useCase.execute(order.id);

    expect(detail.review).toMatchObject({ needed: false, reviewedAt: '2026-12-02T09:00:00.000Z', reviewedBy: 'Beatriz Lira' });
  });

  it('PED-18: ações permitidas seguem a regra do domínio para o pedido', async () => {
    const paid = orders.seed({ status: 'paid', needsReview: true });
    const paidWithLabel = orders.seed({ status: 'paid', labelUrl: 'https://melhorenvio.test/etiqueta.pdf' });
    const pending = orders.seed({ status: 'pending_payment', paymentStatus: 'unpaid' });

    expect((await useCase.execute(paid.id)).actions).toEqual(['generateLabel', 'ship', 'markReviewed']);
    expect((await useCase.execute(paidWithLabel.id)).actions).toEqual(['ship']);
    expect((await useCase.execute(pending.id)).actions).toEqual(['cancel']);
  });
});
