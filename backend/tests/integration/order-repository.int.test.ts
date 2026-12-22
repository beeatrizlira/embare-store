import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { Money } from '../../src/modules/checkout/domain/money';
import { calculateOrderTotals } from '../../src/modules/checkout/domain/pricing';
import type { OrderDraft } from '../../src/modules/checkout/application/ports';
import { StrapiOrderRepository } from '../../src/modules/checkout/infrastructure/strapi/order-repository';
import { StrapiTransactionRunner } from '../../src/modules/checkout/infrastructure/strapi/transaction-runner';
import { startStrapi, stopStrapi } from './setup/strapi';
import { createCoupon, orderById, RECIPIENT } from './support/fixtures';

let app: Core.Strapi;
let repository: StrapiOrderRepository;
let transactions: StrapiTransactionRunner;

beforeAll(async () => {
  app = await startStrapi();
  repository = new StrapiOrderRepository(app);
  transactions = new StrapiTransactionRunner(app);
});

afterAll(async () => {
  await stopStrapi(app);
});

function draft(overrides: Partial<OrderDraft> = {}): OrderDraft {
  const lines = [
    {
      productId: 10,
      variantId: 20,
      name: 'Anel',
      slug: 'anel',
      variantDescription: 'Dourado / 16',
      quantity: 2,
      unitPrice: Money.fromCents(10_000),
      lineTotal: Money.fromCents(20_000),
    },
  ];
  return {
    customerEmail: 'cliente@teste.local',
    userId: null,
    paymentMethod: 'pix',
    lines,
    totals: calculateOrderTotals({
      lines: lines.map((line) => line.lineTotal),
      couponDiscount: Money.fromCents(2_000),
      shipping: Money.fromCents(1_500),
      method: 'pix',
    }),
    coupon: null,
    shipping: { serviceId: 1, name: 'PAC', carrier: 'Correios', price: Money.fromCents(1_500), deadline: 5 },
    recipient: { ...RECIPIENT, complement: '' },
    ...overrides,
  };
}

describe('StrapiOrderRepository.create', () => {
  it('PAY-08: grava forma de pagamento, desconto Pix e valores convertidos para reais', async () => {
    const created = await repository.create(draft());
    const saved = await app.db
      .query('api::pedido.pedido')
      .findOne({ where: { id: created.id }, populate: { items: true } });

    expect(created.orderNumber).toMatch(/^PED-\d{8}-[A-Z0-9]{6}$/);
    expect(saved).toMatchObject({
      orderNumber: created.orderNumber,
      customerEmail: 'cliente@teste.local',
      customerName: 'Cliente Teste',
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentMethod: 'pix',
      shipping_service: 'PAC',
      shipping_carrier: 'Correios',
      shipping_service_id: 1,
      shipping_deadline: 5,
      recipient_address: { ...RECIPIENT, complement: '' },
    });
    expect(Number(saved.subtotal)).toBe(200);
    expect(Number(saved.discountTotal)).toBe(20);
    expect(Number(saved.pixDiscount)).toBe(9);
    expect(Number(saved.shippingTotal)).toBe(15);
    expect(Number(saved.shipping_price)).toBe(15);
    expect(Number(saved.total)).toBe(186);
    expect(saved.items).toHaveLength(1);
    expect(saved.items[0]).toMatchObject({
      productId: 10,
      productVariantId: 20,
      productName: 'Anel',
      productSlug: 'anel',
      variantDescription: 'Dourado / 16',
      quantity: 2,
    });
    expect(Number(saved.items[0].unitPrice)).toBe(100);
    expect(Number(saved.items[0].lineTotal)).toBe(200);
  });

  it('vincula o cupom aplicado', async () => {
    const coupon = await createCoupon(app, { code: 'REPO10', discountValue: 20 });
    const created = await repository.create(
      draft({ coupon: { couponId: coupon.id, code: 'REPO10', discount: Money.fromCents(2_000) } }),
    );

    const saved = await app.db
      .query('api::pedido.pedido')
      .findOne({ where: { id: created.id }, populate: { coupon: true } });
    expect(saved.couponCode).toBe('REPO10');
    expect(saved.coupon.id).toBe(coupon.id);
  });
});

describe('StrapiOrderRepository: leitura', () => {
  it('encontra o pedido pela sessao vinculada com total em Money e itens', async () => {
    const created = await repository.create(draft());
    await repository.attachSession(created.id, 'cs_test_repoA', 'pi_repoA');

    const snapshot = await repository.findBySessionId('cs_test_repoA');

    expect(snapshot).toMatchObject({
      id: created.id,
      orderNumber: created.orderNumber,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentMethod: 'pix',
      stockApplied: false,
      couponId: null,
      items: [{ productId: 10, productVariantId: 20, quantity: 2, productName: 'Anel', variantDescription: 'Dourado / 16' }],
    });
    expect(snapshot!.total.cents).toBe(18_600);
  });

  it('encontra pelo id do pedido, pelo payment intent e pela sessao', async () => {
    const created = await repository.create(draft());
    await repository.attachSession(created.id, 'cs_test_repoB', 'pi_repoB');

    expect((await repository.findByPaymentRefs({ orderId: created.id }))?.id).toBe(created.id);
    expect((await repository.findByPaymentRefs({ paymentIntentId: 'pi_repoB' }))?.id).toBe(created.id);
    expect((await repository.findByPaymentRefs({ sessionId: 'cs_test_repoB' }))?.id).toBe(created.id);
  });

  it('devolve null quando nao ha pedido', async () => {
    expect(await repository.findBySessionId('cs_test_inexistente')).toBeNull();
    expect(await repository.findByPaymentRefs({})).toBeNull();
  });
});

describe('StrapiOrderRepository.applyTransition', () => {
  it('PAY-31: confirma uma vez e recusa a segunda confirmacao', async () => {
    const { id } = await repository.create(draft());

    const first = await repository.applyTransition(id, 'paid', { paymentIntentId: 'pi_t1', paymentMethod: 'pix' }, undefined, {
      stockApplied: true,
    });
    const second = await repository.applyTransition(id, 'paid', {}, undefined, { stockApplied: true });

    expect(first).toBe(true);
    expect(second).toBe(false);
    const saved = await orderById(app, id);
    expect(saved).toMatchObject({
      status: 'paid',
      paymentStatus: 'paid',
      stockApplied: true,
      stripePaymentIntentId: 'pi_t1',
      stripePaymentMethod: 'pix',
    });
    expect(saved.paidAt).not.toBeNull();
  });

  it('PAY-36: falha de pagamento em pedido pago e recusada', async () => {
    const { id } = await repository.create(draft());
    await repository.applyTransition(id, 'paid', {});

    expect(await repository.applyTransition(id, 'failed', {})).toBe(false);
    expect(await orderById(app, id)).toMatchObject({ status: 'paid', paymentStatus: 'paid' });
  });

  it('expiracao cancela o pedido nao pago e registra a data', async () => {
    const { id } = await repository.create(draft());

    expect(await repository.applyTransition(id, 'expired', {})).toBe(true);
    const saved = await orderById(app, id);
    expect(saved).toMatchObject({ status: 'canceled', paymentStatus: 'unpaid' });
    expect(saved.canceledAt).not.toBeNull();
  });

  it('evento sem transicao nao muda nada', async () => {
    const { id } = await repository.create(draft());

    expect(await repository.applyTransition(id, 'pending', {})).toBe(false);
    expect(await orderById(app, id)).toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid' });
  });

  it('rollback da transacao desfaz a transicao', async () => {
    const { id } = await repository.create(draft());

    await expect(
      transactions.run(async (tx) => {
        await repository.applyTransition(id, 'paid', {}, tx, { stockApplied: true });
        throw new Error('falha depois da transicao');
      }),
    ).rejects.toThrow('falha depois da transicao');

    expect(await orderById(app, id)).toMatchObject({
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      stockApplied: false,
    });
  });
});

describe('StrapiOrderRepository: cancelamento e revisao', () => {
  it('PAY-27: cancela o pedido e registra a data', async () => {
    const { id } = await repository.create(draft());

    await repository.cancel(id);

    const saved = await orderById(app, id);
    expect(saved.status).toBe('canceled');
    expect(saved.canceledAt).not.toBeNull();
  });

  it('marca revisao acumulando notas com data', async () => {
    const { id } = await repository.create(draft());

    await repository.flagForReview(id, 'Primeira nota.');
    await repository.flagForReview(id, 'Segunda nota.');

    const saved = await orderById(app, id);
    expect(saved.needsReview).toBe(true);
    const lines = String(saved.notes).split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^\[\d{4}-\d{2}-\d{2}T[^\]]+\] Primeira nota\.$/);
    expect(lines[1]).toMatch(/^\[\d{4}-\d{2}-\d{2}T[^\]]+\] Segunda nota\.$/);
  });
});

describe('StrapiOrderRepository: checkout e token público', () => {
  const PUBLIC_TOKEN_FORMAT = /^[A-Za-z0-9_-]{22}$/;

  it('ASA-19: gera um token público base64url de 22 caracteres, diferente por pedido', async () => {
    const first = await repository.create(draft());
    const second = await repository.create(draft());

    expect(first.publicToken).toMatch(PUBLIC_TOKEN_FORMAT);
    expect(second.publicToken).toMatch(PUBLIC_TOKEN_FORMAT);
    expect(first.publicToken).not.toBe(second.publicToken);
    expect((await orderById(app, first.id)).publicToken).toBe(first.publicToken);
  });

  it('ASA-19: publicToken é privado e não aparece em GET /api/me/pedidos', async () => {
    const role = await app.db
      .query('plugin::users-permissions.role')
      .findOne({ where: { type: 'authenticated' } });
    await app.db
      .query('plugin::users-permissions.permission')
      .create({ data: { action: 'api::pedido.pedido.me', role: role.id } });
    const suffix = Math.random().toString(36).slice(2, 8);
    const user = await app.plugin('users-permissions').service('user').add({
      username: `cliente-${suffix}`,
      email: `cliente-${suffix}@teste.local`,
      password: 'Senha-de-teste-1',
      provider: 'local',
      confirmed: true,
      role: role.id,
    });
    const jwt = app.plugin('users-permissions').service('jwt').issue({ id: user.id });
    const created = await repository.create(draft({ userId: user.id }));
    expect((await orderById(app, created.id)).publicToken).toBe(created.publicToken);

    const response = await fetch(`http://127.0.0.1:${process.env.PORT}/api/me/pedidos`, {
      headers: { Authorization: `Bearer ${jwt}` },
    });
    const body = await response.json();

    expect(app.contentType('api::pedido.pedido').attributes.publicToken).toMatchObject({ private: true });
    expect(response.status).toBe(200);
    expect(body.data.map((order: { orderNumber: string }) => order.orderNumber)).toEqual([created.orderNumber]);
    expect(body.data[0]).not.toHaveProperty('publicToken');
    expect(JSON.stringify(body)).not.toContain(created.publicToken);
  });

  it('acha pelo paymentCheckoutId gravado e devolve o id do checkout no snapshot', async () => {
    const created = await repository.create(draft());
    expect((await repository.findByPublicToken(created.publicToken))?.paymentCheckoutId).toBeNull();

    await repository.attachCheckout(created.id, 'chk_repoA');

    const snapshot = await repository.findByCheckout({ checkoutId: 'chk_repoA', orderId: null });
    expect(snapshot).toMatchObject({ id: created.id, orderNumber: created.orderNumber, paymentCheckoutId: 'chk_repoA' });
    expect((await orderById(app, created.id)).paymentCheckoutId).toBe('chk_repoA');
  });

  it('ASA-41: sem checkout gravado, acha pelo id do pedido', async () => {
    const created = await repository.create(draft());

    expect((await repository.findByCheckout({ checkoutId: 'chk_ainda_nao_gravado', orderId: created.id }))?.id).toBe(
      created.id,
    );
    expect((await repository.findByCheckout({ checkoutId: null, orderId: created.id }))?.id).toBe(created.id);
  });

  it('o checkout gravado tem prioridade sobre o id do pedido', async () => {
    const first = await repository.create(draft());
    const second = await repository.create(draft());
    await repository.attachCheckout(first.id, 'chk_repoB');

    expect((await repository.findByCheckout({ checkoutId: 'chk_repoB', orderId: second.id }))?.id).toBe(first.id);
  });

  it('findByCheckout devolve null quando nenhum bate', async () => {
    expect(await repository.findByCheckout({ checkoutId: 'chk_inexistente', orderId: 999_999 })).toBeNull();
    expect(await repository.findByCheckout({ checkoutId: 'chk_inexistente', orderId: null })).toBeNull();
    expect(await repository.findByCheckout({ checkoutId: null, orderId: null })).toBeNull();
  });

  it('findByPublicToken acha o pedido e devolve null para token inexistente', async () => {
    const created = await repository.create(draft());

    const snapshot = await repository.findByPublicToken(created.publicToken);

    expect(snapshot).toMatchObject({ id: created.id, orderNumber: created.orderNumber, status: 'pending_payment' });
    expect(snapshot!.total.cents).toBe(18_600);
    expect(await repository.findByPublicToken('tokenInexistente123456')).toBeNull();
  });
});
