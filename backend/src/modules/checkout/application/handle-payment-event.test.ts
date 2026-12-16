import { beforeEach, describe, expect, it } from 'vitest';
import type { PaymentEventType } from '../domain/payment-transitions';
import { HandlePaymentEvent } from './handle-payment-event';
import {
  FakeCouponUsage,
  FakeInventory,
  FakeLabelScheduler,
  FakeLogger,
  FakeTransactionRunner,
  InMemoryOrderRepository,
  type StoredOrder,
} from './testing/fakes';

const ITEM = { productId: 10, productVariantId: null, quantity: 1, productName: 'Anel' };
const COUPON_ID = 7;

let orders: InMemoryOrderRepository;
let inventory: FakeInventory;
let couponUsage: FakeCouponUsage;
let transactions: FakeTransactionRunner;
let labels: FakeLabelScheduler;
let logger: FakeLogger;
let useCase: HandlePaymentEvent;

beforeEach(() => {
  orders = new InMemoryOrderRepository();
  inventory = new FakeInventory();
  couponUsage = new FakeCouponUsage();
  transactions = new FakeTransactionRunner([orders, inventory, couponUsage]);
  labels = new FakeLabelScheduler();
  logger = new FakeLogger();
  useCase = new HandlePaymentEvent({ orders, transactions, inventory, couponUsage, labels, logger });
  inventory.setStock(ITEM, 2);
  couponUsage.setCoupon(COUPON_ID, 5);
});

const pendingOrder = (overrides: Partial<StoredOrder> = {}) =>
  orders.seed({ items: [ITEM], couponId: COUPON_ID, ...overrides });

const send = (type: PaymentEventType, order: StoredOrder) =>
  useCase.execute({ type, refs: { orderId: order.id, sessionId: order.sessionId ?? undefined } });

describe('Pix pendente', () => {
  it('PAY-10: sessao concluida sem pagamento mantem o pedido aguardando pagamento', async () => {
    const order = pendingOrder({ paymentMethod: 'pix' });

    const result = await send('pending', order);

    expect(result).toEqual({ handled: true, updated: false });
    expect(orders.byId(order.id)).toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid' });
  });

  it('PAY-11: sessao concluida sem pagamento nao mexe no estoque nem no cupom', async () => {
    const order = pendingOrder({ paymentMethod: 'pix' });

    await send('pending', order);

    expect(inventory.stockOf(ITEM)).toBe(2);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(0);
    expect(labels.scheduled).toEqual([]);
  });
});

describe('pagamento confirmado', () => {
  it('PAY-12: Pix pago confirma o pedido, baixa estoque, conta o cupom e marca stockApplied', async () => {
    const order = pendingOrder({ paymentMethod: 'pix' });

    const result = await send('paid', order);

    expect(result).toEqual({ handled: true, updated: true, orderId: order.id, needsReview: false });
    expect(orders.byId(order.id)).toMatchObject({
      status: 'paid',
      paymentStatus: 'paid',
      stockApplied: true,
      needsReview: false,
    });
    expect(inventory.stockOf(ITEM)).toBe(1);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(1);
  });

  it('PAY-37: agenda a etiqueta quando confirma sem revisao', async () => {
    const order = pendingOrder();

    await send('paid', order);

    expect(labels.scheduled).toEqual([order.id]);
  });

  it('PAY-31: confirmacao repetida aplica estoque, cupom e etiqueta uma unica vez', async () => {
    const order = pendingOrder();

    await send('paid', order);
    const second = await send('paid', order);

    expect(second).toEqual({ handled: true, updated: false, orderId: order.id });
    expect(inventory.stockOf(ITEM)).toBe(1);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(1);
    expect(labels.scheduled).toEqual([order.id]);
  });

  it('PAY-32: sem estoque fica pago, em revisao, com stockApplied falso e estoque intacto', async () => {
    inventory.setStock(ITEM, 0);
    const order = pendingOrder();

    const result = await send('paid', order);

    expect(result).toEqual({ handled: true, updated: true, orderId: order.id, needsReview: true });
    const saved = orders.byId(order.id);
    expect(saved).toMatchObject({ paymentStatus: 'paid', status: 'paid', needsReview: true, stockApplied: false });
    expect(inventory.stockOf(ITEM)).toBe(0);
    expect(saved.notes.join(' ')).toContain('Pagamento confirmado sem estoque suficiente (Anel)');
    expect(couponUsage.usage.get(COUPON_ID)).toBe(1);
    expect(labels.scheduled).toEqual([]);
    expect(logger.warnings).toHaveLength(1);
    expect(logger.warnings[0]).toContain(`pedido ${order.id}`);
  });

  it('PAY-33: cupom acima do limite coloca o pedido em revisao sem etiqueta', async () => {
    couponUsage.setCoupon(COUPON_ID, 1, 1);
    const order = pendingOrder();

    const result = await send('paid', order);

    expect(result.needsReview).toBe(true);
    const saved = orders.byId(order.id);
    expect(saved).toMatchObject({ paymentStatus: 'paid', needsReview: true, stockApplied: true });
    expect(saved.notes.join(' ')).toContain('Cupom usado acima do limite configurado.');
    expect(inventory.stockOf(ITEM)).toBe(1);
    expect(labels.scheduled).toEqual([]);
  });

  it('confirma pedido sem cupom sem registrar uso de cupom', async () => {
    const order = pendingOrder({ couponId: null });

    await send('paid', order);

    expect(couponUsage.usage.get(COUPON_ID)).toBe(0);
    expect(orders.byId(order.id).paymentStatus).toBe('paid');
  });
});

describe('falha e expiracao', () => {
  it('PAY-13: falha de pagamento em pedido nao pago vira payment_failed', async () => {
    const order = pendingOrder({ paymentMethod: 'pix' });

    const result = await send('failed', order);

    expect(result).toEqual({ handled: true, updated: true, orderId: order.id });
    expect(orders.byId(order.id)).toMatchObject({ status: 'payment_failed', paymentStatus: 'failed' });
  });

  it('PAY-14: expiracao de pedido nao pago cancela o pedido', async () => {
    const order = pendingOrder({ paymentMethod: 'pix' });

    await send('expired', order);

    expect(orders.byId(order.id)).toMatchObject({ status: 'canceled', paymentStatus: 'unpaid' });
  });

  it.each(['failed', 'expired'] as const)('PAY-36: %s em pedido pago mantem o pedido pago', async (type) => {
    const order = pendingOrder();
    await send('paid', order);

    const result = await send(type, order);

    expect(result.updated).toBe(false);
    expect(orders.byId(order.id)).toMatchObject({ status: 'paid', paymentStatus: 'paid' });
    expect(inventory.stockOf(ITEM)).toBe(1);
  });
});

describe('reembolso', () => {
  it('PAY-34: reembolso total devolve o estoque aplicado e libera o cupom', async () => {
    const order = pendingOrder();
    await send('paid', order);

    const result = await send('refunded', order);

    expect(result).toEqual({ handled: true, updated: true, orderId: order.id });
    expect(orders.byId(order.id)).toMatchObject({
      status: 'refunded',
      paymentStatus: 'refunded',
      stockApplied: false,
    });
    expect(inventory.stockOf(ITEM)).toBe(2);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(0);
  });

  it('PAY-34: reembolso total sem estoque aplicado nao mexe no estoque e libera o cupom', async () => {
    inventory.setStock(ITEM, 0);
    const order = pendingOrder();
    await send('paid', order);
    inventory.setStock(ITEM, 3);

    await send('refunded', order);

    expect(inventory.stockOf(ITEM)).toBe(3);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(0);
  });

  it('PAY-34: reembolso total repetido devolve o estoque uma unica vez', async () => {
    const order = pendingOrder();
    await send('paid', order);

    await send('refunded', order);
    const second = await send('refunded', order);

    expect(second.updated).toBe(false);
    expect(inventory.stockOf(ITEM)).toBe(2);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(0);
  });

  it('PAY-35: reembolso parcial vira partially_refunded sem alterar o estoque', async () => {
    const order = pendingOrder();
    await send('paid', order);

    const result = await send('partially_refunded', order);

    expect(result.updated).toBe(true);
    expect(orders.byId(order.id)).toMatchObject({ status: 'paid', paymentStatus: 'partially_refunded' });
    expect(inventory.stockOf(ITEM)).toBe(1);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(1);
  });
});

describe('eventos sem efeito', () => {
  it('evento ignorado nao e tratado', async () => {
    const order = pendingOrder();

    expect(await send('ignored', order)).toEqual({ handled: false, updated: false });
    expect(orders.byId(order.id).paymentStatus).toBe('unpaid');
  });

  it('pedido nao identificado nao muda nada', async () => {
    const result = await useCase.execute({ type: 'paid', refs: { orderId: 999 } });

    expect(result).toEqual({ handled: true, updated: false });
    expect(inventory.stockOf(ITEM)).toBe(2);
  });
});
