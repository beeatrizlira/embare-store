import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import type { OrderListQuery } from '../../src/modules/orders/application/ports';
import { guardFor } from '../../src/modules/orders/domain/order-actions';
import { StrapiAdminOrderRepository } from '../../src/modules/orders/infrastructure/strapi/admin-order-repository';
import { startStrapi, stopStrapi } from './setup/strapi';
import { orderRow, seedAdminOrder } from './support/orders-admin';

let app: Core.Strapi;
let repository: StrapiAdminOrderRepository;

beforeAll(async () => {
  app = await startStrapi();
  repository = new StrapiAdminOrderRepository(app);
});

afterAll(async () => {
  await stopStrapi(app);
});

beforeEach(async () => {
  await app.db.query('api::pedido.pedido').deleteMany({ where: {} });
});

const query = (overrides: Partial<OrderListQuery> = {}): OrderListQuery => ({
  status: null,
  needsReview: false,
  search: '',
  page: 1,
  pageSize: 20,
  ...overrides,
});

describe('list', () => {
  it('PED-02: devolve os pedidos do mais recente ao mais antigo, com os campos da lista', async () => {
    const older = await seedAdminOrder(app, { createdAt: new Date('2026-12-01T10:00:00.000Z') });
    const newer = await seedAdminOrder(app, {
      createdAt: new Date('2026-12-03T10:00:00.000Z'),
      status: 'shipped',
      needsReview: true,
      paymentMethod: 'card',
    });

    const { rows, total } = await repository.list(query());

    expect(total).toBe(2);
    expect(rows.map((row) => row.id)).toEqual([newer.id, older.id]);
    expect(rows[0]).toEqual({
      id: newer.id,
      orderNumber: newer.orderNumber,
      createdAt: '2026-12-03T10:00:00.000Z',
      customerName: 'Cliente Teste',
      recipientName: 'Cliente Teste',
      customerEmail: 'cliente@teste.local',
      total: 186,
      paymentMethod: 'card',
      status: 'shipped',
      needsReview: true,
    });
  });

  it('PED-03: filtra por status', async () => {
    await seedAdminOrder(app, { status: 'paid' });
    const shipped = await seedAdminOrder(app, { status: 'shipped' });

    const { rows, total } = await repository.list(query({ status: 'shipped' }));

    expect(rows.map((row) => row.id)).toEqual([shipped.id]);
    expect(total).toBe(1);
  });

  it('PED-05: filtra os que precisam de revisão', async () => {
    await seedAdminOrder(app, { needsReview: false });
    const flagged = await seedAdminOrder(app, { needsReview: true });

    const { rows } = await repository.list(query({ needsReview: true }));

    expect(rows.map((row) => row.id)).toEqual([flagged.id]);
  });

  it('PED-06: busca por número, nome ou e-mail sem diferenciar maiúsculas', async () => {
    const byNumber = await seedAdminOrder(app, { orderNumber: 'PED-20261201-ABC123' });
    const byName = await seedAdminOrder(app, { customerName: 'Joana Prado' });
    const byEmail = await seedAdminOrder(app, { customerEmail: 'lu.mendes@exemplo.com' });
    await seedAdminOrder(app, { customerName: 'Outra Pessoa', customerEmail: 'outra@exemplo.com' });

    expect((await repository.list(query({ search: 'abc123' }))).rows.map((row) => row.id)).toEqual([byNumber.id]);
    expect((await repository.list(query({ search: 'JOANA' }))).rows.map((row) => row.id)).toEqual([byName.id]);
    expect((await repository.list(query({ search: 'Lu.Mendes' }))).rows.map((row) => row.id)).toEqual([byEmail.id]);
  });

  it('PED-07: pagina e conta o total com os mesmos filtros', async () => {
    for (let day = 1; day <= 5; day++) {
      await seedAdminOrder(app, { status: 'paid', createdAt: new Date(`2026-12-0${day}T10:00:00.000Z`) });
    }
    await seedAdminOrder(app, { status: 'canceled' });

    const { rows, total } = await repository.list(query({ status: 'paid', page: 2, pageSize: 2 }));

    expect(total).toBe(5);
    expect(rows.map((row) => row.createdAt)).toEqual(['2026-12-03T10:00:00.000Z', '2026-12-02T10:00:00.000Z']);
  });
});

describe('findById', () => {
  it('PED-12: lê o pedido com itens, valores, frete e endereço', async () => {
    const order = await seedAdminOrder(app, { needsReview: true, notes: 'Valor pago diferente do total do pedido.' });

    const record = await repository.findById(order.id);

    expect(record).toMatchObject({
      id: order.id,
      orderNumber: order.orderNumber,
      status: 'paid',
      paymentStatus: 'paid',
      paymentMethod: 'pix',
      paidAt: '2026-12-01T12:05:00.000Z',
      items: [{ productId: 1, productName: 'Anel Lua', variantDescription: 'Prata / 16', quantity: 2, unitPrice: 100, lineTotal: 200 }],
      subtotal: 200,
      couponCode: 'BEMVINDA',
      discountTotal: 20,
      pixDiscount: 9,
      shippingTotal: 15,
      total: 186,
      shippingServiceId: 1,
      shippingService: 'PAC',
      shippingCarrier: 'Correios',
      shippingDeadline: 5,
      needsReview: true,
      notes: 'Valor pago diferente do total do pedido.',
    });
    expect(record?.recipient).toMatchObject({ name: 'Cliente Teste', zipcode: '01001000' });
  });

  it('PED-14: pedido inexistente devolve null', async () => {
    expect(await repository.findById(999_999)).toBeNull();
  });
});

describe('PED-34: updateIf', () => {
  it('altera quando a guarda bate', async () => {
    const order = await seedAdminOrder(app, { status: 'paid' });

    const updated = await repository.updateIf(order.id, guardFor('ship'), { status: 'shipped', trackingCode: 'BR1' });

    expect(updated).toBe(true);
    expect(await orderRow(app, order.id)).toMatchObject({ status: 'shipped', shipping_tracking_code: 'BR1' });
  });

  it('não altera e devolve false quando o status mudou', async () => {
    const order = await seedAdminOrder(app, { status: 'refunded', paymentStatus: 'refunded' });

    const updated = await repository.updateIf(order.id, guardFor('ship'), { status: 'shipped', trackingCode: 'BR1' });

    expect(updated).toBe(false);
    expect(await orderRow(app, order.id)).toMatchObject({ status: 'refunded', shipping_tracking_code: null });
  });

  it('cancelamento confere também o pagamento', async () => {
    const order = await seedAdminOrder(app, { status: 'pending_payment', paymentStatus: 'paid', paidAt: null });

    expect(await repository.updateIf(order.id, guardFor('cancel'), { status: 'canceled', canceledAt: new Date() })).toBe(false);
    expect((await orderRow(app, order.id)).status).toBe('pending_payment');
  });

  it('revisão grava quem e quando e só vale com revisão pendente', async () => {
    const order = await seedAdminOrder(app, { needsReview: true });
    const reviewedAt = new Date('2026-12-28T15:30:00.000Z');

    expect(await repository.updateIf(order.id, guardFor('markReviewed'), { needsReview: false, reviewedAt, reviewedBy: 'Beatriz Lira' })).toBe(true);
    expect(await repository.updateIf(order.id, guardFor('markReviewed'), { needsReview: false, reviewedAt, reviewedBy: 'Outra' })).toBe(false);

    const record = await repository.findById(order.id);
    expect(record).toMatchObject({ needsReview: false, reviewedAt: '2026-12-28T15:30:00.000Z', reviewedBy: 'Beatriz Lira' });
  });
});

describe('trava da etiqueta', () => {
  const now = new Date('2026-12-28T12:00:00.000Z');
  const staleBefore = new Date('2026-12-28T11:55:00.000Z');

  it('PED-45: pega trava vazia e recusa a segunda tentativa', async () => {
    const order = await seedAdminOrder(app);

    expect(await repository.claimLabel(order.id, now, staleBefore)).toBe(true);
    expect(await repository.claimLabel(order.id, now, staleBefore)).toBe(false);
    expect(new Date((await orderRow(app, order.id)).melhor_envio_lock_at).toISOString()).toBe(now.toISOString());
  });

  it('PED-45: recusa trava pega há menos de 5 minutos', async () => {
    const order = await seedAdminOrder(app, { melhor_envio_lock_at: new Date('2026-12-28T11:55:01.000Z') });

    expect(await repository.claimLabel(order.id, now, staleBefore)).toBe(false);
  });

  it('PED-46: assume trava de 5 minutos ou mais', async () => {
    const order = await seedAdminOrder(app, { melhor_envio_lock_at: new Date('2026-12-28T11:55:00.000Z') });

    expect(await repository.claimLabel(order.id, now, staleBefore)).toBe(true);
  });

  it('PED-43/PED-44: recusa pedido com etiqueta ou fora de pago/em preparação', async () => {
    const withLabel = await seedAdminOrder(app, { melhor_envio_label_url: 'https://melhorenvio.test/etiqueta.pdf' });
    const shipped = await seedAdminOrder(app, { status: 'shipped' });
    const processing = await seedAdminOrder(app, { status: 'processing' });

    expect(await repository.claimLabel(withLabel.id, now, staleBefore)).toBe(false);
    expect(await repository.claimLabel(shipped.id, now, staleBefore)).toBe(false);
    expect(await repository.claimLabel(processing.id, now, staleBefore)).toBe(true);
  });

  it('PED-19/PED-43: link de etiqueta vazio conta como sem etiqueta na leitura e na trava', async () => {
    const order = await seedAdminOrder(app, { melhor_envio_label_url: '' });

    expect((await repository.findById(order.id))?.labelUrl).toBeNull();
    expect(await repository.claimLabel(order.id, now, staleBefore)).toBe(true);
  });

  it('PED-19: guarda da etiqueta aceita link vazio e recusa link preenchido', async () => {
    const empty = await seedAdminOrder(app, { melhor_envio_label_url: '' });
    const filled = await seedAdminOrder(app, { melhor_envio_label_url: 'https://melhorenvio.test/etiqueta.pdf' });

    expect(await repository.updateIf(empty.id, guardFor('generateLabel'), { status: 'processing' })).toBe(true);
    expect(await repository.updateIf(filled.id, guardFor('generateLabel'), { status: 'processing' })).toBe(false);
    expect((await orderRow(app, filled.id)).status).toBe('paid');
  });

  it('PED-46/PED-47: liberar com outra data não solta a trava que outra geração assumiu', async () => {
    const order = await seedAdminOrder(app, { melhor_envio_lock_at: new Date('2026-12-28T11:50:00.000Z') });
    expect(await repository.claimLabel(order.id, now, staleBefore)).toBe(true);

    await repository.releaseLabel(order.id, new Date('2026-12-28T11:50:00.000Z'));
    expect(new Date((await orderRow(app, order.id)).melhor_envio_lock_at).toISOString()).toBe(now.toISOString());

    await repository.releaseLabel(order.id, now);
    expect((await orderRow(app, order.id)).melhor_envio_lock_at).toBeNull();
  });

  it('PED-47: grava carrinho e link e libera a trava', async () => {
    const order = await seedAdminOrder(app);
    await repository.claimLabel(order.id, now, staleBefore);

    await repository.saveLabelCart(order.id, 'cart-uuid');
    await repository.saveLabelUrl(order.id, 'https://melhorenvio.test/etiqueta.pdf');
    await repository.releaseLabel(order.id, now);

    expect(await orderRow(app, order.id)).toMatchObject({
      melhor_envio_cart_id: 'cart-uuid',
      melhor_envio_label_url: 'https://melhorenvio.test/etiqueta.pdf',
      melhor_envio_lock_at: null,
    });
  });
});
