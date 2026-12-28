import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import { RECIPIENT, couponUsage, createCoupon, createProduct, stocksOf } from './support/fixtures';
import {
  READ_ORDERS,
  adminRequest,
  createAdmin,
  orderRow,
  seedAdminOrder,
  type TestAdmin,
} from './support/orders-admin';

const CHANGED = 'O pedido foi alterado enquanto você olhava. Recarregue a página e confira.';
const PAID_CANCEL =
  'Pedido pago não pode ser cancelado por aqui. Para devolver o dinheiro, faça o reembolso no painel do Asaas; o pedido muda para Reembolsado sozinho.';

let app: Core.Strapi;
let editor: TestAdmin;
let unnamedEditor: TestAdmin;
let readerOnly: TestAdmin;

beforeAll(async () => {
  app = await startStrapi();
  editor = await createAdmin(app, { permissions: 'super', firstname: 'Beatriz', lastname: 'Lira' });
  unnamedEditor = await createAdmin(app, { permissions: 'super', firstname: '', lastname: null });
  readerOnly = await createAdmin(app, { permissions: [READ_ORDERS] });
});

afterAll(async () => {
  await stopStrapi(app);
});

beforeEach(async () => {
  await app.db.query('api::pedido.pedido').deleteMany({ where: {} });
});

const act = (id: number, action: string, body?: unknown, token: string | null = editor.token) =>
  adminRequest('POST', `/orders/${id}/${action}`, token, body);

async function expectUnchanged(id: number, before: any) {
  const after = await orderRow(app, id);
  expect(after.status).toBe(before.status);
  expect(after.paymentStatus).toBe(before.paymentStatus);
  expect(after.needsReview).toBe(before.needsReview);
  expect(after.shipping_tracking_code).toBe(before.shipping_tracking_code);
  expect(after.canceledAt).toEqual(before.canceledAt);
  expect(after.reviewedAt).toEqual(before.reviewedAt);
}

describe('POST /orders/:id/ship', () => {
  it.each(['paid', 'processing'])('PED-20: pedido %s vira enviado com o código sem espaços nas pontas', async (status) => {
    const order = await seedAdminOrder(app, { status });

    const response = await act(order.id, 'ship', { trackingCode: '  BR123456789BR  ' });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ id: order.id, status: 'shipped', shipping: { trackingCode: 'BR123456789BR' } });
    expect(response.body.data.actions).toEqual(['deliver']);
    expect(await orderRow(app, order.id)).toMatchObject({ status: 'shipped', shipping_tracking_code: 'BR123456789BR' });
  });

  it.each([
    ['sem código', {}, 'Informe o código de rastreio.'],
    ['código só com espaços', { trackingCode: '   ' }, 'Informe o código de rastreio.'],
    ['código que não é texto', { trackingCode: 123 }, 'Informe o código de rastreio.'],
    ['código com 65 caracteres', { trackingCode: 'B'.repeat(65) }, 'O código de rastreio pode ter no máximo 64 caracteres.'],
  ])('PED-21/PED-22: %s responde 400 e não altera o pedido', async (_name, body, message) => {
    const order = await seedAdminOrder(app);

    const response = await act(order.id, 'ship', body);

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe(message);
    await expectUnchanged(order.id, order);
  });

  it('PED-22: código com 64 caracteres é aceito', async () => {
    const order = await seedAdminOrder(app);

    expect((await act(order.id, 'ship', { trackingCode: 'B'.repeat(64) })).status).toBe(200);
  });

  it.each(['pending_payment', 'shipped', 'delivered', 'canceled', 'refunded', 'payment_failed'])(
    'PED-23: pedido %s responde 409 e não altera o pedido',
    async (status) => {
      const order = await seedAdminOrder(app, { status });

      const response = await act(order.id, 'ship', { trackingCode: 'BR1' });

      expect(response.status).toBe(409);
      expect(response.body.error.message).toBe('Só dá para marcar como enviado um pedido pago ou em preparação.');
      await expectUnchanged(order.id, order);
    },
  );
});

describe('POST /orders/:id/deliver', () => {
  it('PED-24: pedido enviado vira entregue', async () => {
    const order = await seedAdminOrder(app, { status: 'shipped', shipping_tracking_code: 'BR1' });

    const response = await act(order.id, 'deliver');

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: 'delivered', actions: [] });
    expect((await orderRow(app, order.id)).status).toBe('delivered');
  });

  it.each(['paid', 'processing', 'delivered', 'canceled'])('PED-25: pedido %s responde 409 e não altera', async (status) => {
    const order = await seedAdminOrder(app, { status });

    const response = await act(order.id, 'deliver');

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('Só dá para marcar como entregue um pedido enviado.');
    await expectUnchanged(order.id, order);
  });
});

describe('POST /orders/:id/cancel', () => {
  it.each([
    ['pending_payment', 'unpaid'],
    ['payment_failed', 'failed'],
  ])('PED-26: pedido %s vira cancelado com a data, sem mexer em estoque nem cupom', async (status, paymentStatus) => {
    const product = await createProduct(app, { price: 100, stock: 3 });
    const coupon = await createCoupon(app, { code: `ADM${Date.now()}`, discountValue: 20 });
    await app.db.query('api::cupom.cupom').updateMany({ where: { id: coupon.id }, data: { usageCount: 1 } });
    const order = await seedAdminOrder(
      app,
      { status, paymentStatus, paidAt: null, couponCode: coupon.code },
      [{ productId: product.publishedId, quantity: 2, unitPrice: 100 }],
    );

    const before = Date.now();
    const response = await act(order.id, 'cancel');

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('canceled');
    const row = await orderRow(app, order.id);
    expect(row.status).toBe('canceled');
    expect(new Date(row.canceledAt).getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(response.body.data.dates.canceledAt).toBe(new Date(row.canceledAt).toISOString());
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([3, 3]);
    expect(await couponUsage(app, coupon.id)).toBe(1);
  });

  it.each(['paid', 'processing', 'shipped', 'delivered'])('PED-27: pedido %s responde 409 indicando o reembolso no Asaas', async (status) => {
    const order = await seedAdminOrder(app, { status });

    const response = await act(order.id, 'cancel');

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe(PAID_CANCEL);
    await expectUnchanged(order.id, order);
  });

  it('PED-28: pedido cancelado responde 409', async () => {
    const order = await seedAdminOrder(app, { status: 'canceled', paymentStatus: 'unpaid' });

    const response = await act(order.id, 'cancel');

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('Este pedido já está cancelado.');
  });

  it('PED-29: pedido reembolsado responde 409', async () => {
    const order = await seedAdminOrder(app, { status: 'refunded', paymentStatus: 'refunded' });

    const response = await act(order.id, 'cancel');

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('Este pedido já foi reembolsado.');
  });

  it('PED-19/PED-27: aguardando pagamento com pagamento já confirmado é recusado pela regra do domínio', async () => {
    const order = await seedAdminOrder(app, { status: 'pending_payment', paymentStatus: 'paid', paidAt: null });

    const response = await act(order.id, 'cancel');

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe(PAID_CANCEL);
    expect((await orderRow(app, order.id)).status).toBe('pending_payment');
  });
});

describe('POST /orders/:id/review', () => {
  it('PED-32: grava quem revisou (nome e sobrenome) e quando, e tira o aviso', async () => {
    const order = await seedAdminOrder(app, { needsReview: true, notes: 'Valor pago diferente.' });

    const before = Date.now();
    const response = await act(order.id, 'review');

    expect(response.status).toBe(200);
    expect(response.body.data.review).toMatchObject({ needed: false, reviewedBy: 'Beatriz Lira' });
    const row = await orderRow(app, order.id);
    expect(row.needsReview).toBe(false);
    expect(row.reviewedBy).toBe('Beatriz Lira');
    expect(new Date(row.reviewedAt).getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(row.status).toBe('paid');
  });

  it('PED-32: admin sem nome fica registrada pelo e-mail', async () => {
    const order = await seedAdminOrder(app, { needsReview: true });

    await act(order.id, 'review', undefined, unnamedEditor.token);

    expect((await orderRow(app, order.id)).reviewedBy).toMatch(/^admin-.+@loja\.test$/);
  });

  it('PED-33: pedido sem revisão pendente responde 409', async () => {
    const order = await seedAdminOrder(app, { needsReview: false });

    const response = await act(order.id, 'review');

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('Este pedido não está marcado para revisão.');
    expect((await orderRow(app, order.id)).reviewedAt).toBeNull();
  });
});

describe('PED-35/PED-36: duas abas', () => {
  it.each([
    ['ship', { status: 'paid' }, { trackingCode: 'BR1' }, 'shipped', 'Só dá para marcar como enviado um pedido pago ou em preparação.'],
    ['deliver', { status: 'shipped' }, undefined, 'delivered', 'Só dá para marcar como entregue um pedido enviado.'],
    ['cancel', { status: 'pending_payment', paymentStatus: 'unpaid', paidAt: null }, undefined, 'canceled', 'Este pedido já está cancelado.'],
  ])('%s simultâneo: um 200, outro 409 com a mensagem de PED-35 ou a recusa do novo estado', async (action, overrides, body, target, refusal) => {
    const order = await seedAdminOrder(app, overrides);

    const responses = await Promise.all([act(order.id, action, body), act(order.id, action, body)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const refused = responses.find((response) => response.status === 409)!;
    expect([CHANGED, refusal]).toContain(refused.body.error.message);
    expect((await orderRow(app, order.id)).status).toBe(target);
  });

  it('revisão simultânea: um 200, outro 409 com a mensagem de PED-35 ou a recusa de revisão', async () => {
    const order = await seedAdminOrder(app, { needsReview: true });

    const responses = await Promise.all([act(order.id, 'review'), act(order.id, 'review')]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const refused = responses.find((response) => response.status === 409)!;
    expect([CHANGED, 'Este pedido não está marcado para revisão.']).toContain(refused.body.error.message);
    expect((await orderRow(app, order.id)).needsReview).toBe(false);
  });
});

describe('PED-55/PED-57: acesso às ações', () => {
  it.each(['ship', 'deliver', 'cancel', 'review'])('sem token, %s responde 401 e não altera', async (action) => {
    const order = await seedAdminOrder(app, { status: 'paid', needsReview: true });

    expect((await act(order.id, action, { trackingCode: 'BR1' }, null)).status).toBe(401);
    await expectUnchanged(order.id, order);
  });

  it.each(['ship', 'deliver', 'cancel', 'review'])('admin só com leitura, %s responde 403 e não altera', async (action) => {
    const order = await seedAdminOrder(app, { status: 'paid', needsReview: true });

    expect((await act(order.id, action, { trackingCode: 'BR1' }, readerOnly.token)).status).toBe(403);
    await expectUnchanged(order.id, order);
  });

  it('PED-14: ação em pedido inexistente responde 404', async () => {
    const response = await act(999_999, 'deliver');

    expect(response.status).toBe(404);
    expect(response.body.error.message).toBe('Pedido não encontrado.');
  });
});

describe('PED-59: log das ações', () => {
  it('registra id do pedido, ação e id da admin, sem dados da cliente', async () => {
    const info = vi.spyOn(app.log, 'info');
    try {
      const order = await seedAdminOrder(app, { needsReview: true });

      await act(order.id, 'ship', { trackingCode: 'BR1' });
      await act(order.id, 'review');

      const lines = info.mock.calls.map((call) => String(call[0])).filter((line) => line.includes('[pedidos-admin]'));
      expect(lines).toEqual([
        `[pedidos-admin] pedido ${order.id}: ship por admin ${editor.id}`,
        `[pedidos-admin] pedido ${order.id}: markReviewed por admin ${editor.id}`,
      ]);
      const text = lines.join('\n');
      for (const personal of [RECIPIENT.name, RECIPIENT.cpf, RECIPIENT.phone, RECIPIENT.street, 'cliente@teste.local', 'Beatriz Lira']) {
        expect(text).not.toContain(personal);
      }
    } finally {
      info.mockRestore();
    }
  });
});
