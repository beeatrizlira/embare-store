import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaymentProviderUnavailableError, type PaymentNotice } from './ports';
import { HandlePaymentNotice } from './handle-payment-notice';
import {
  FakeCouponUsage,
  FakeInventory,
  FakeLabelScheduler,
  FakeLogger,
  FakeOrderPaidNotifier,
  FakePaymentGateway,
  FakeTransactionRunner,
  InMemoryOrderRepository,
  type StoredOrder,
} from './testing/fakes';

const ITEM = { productId: 10, productVariantId: null, quantity: 1, productName: 'Anel' };
const COUPON_ID = 7;
const TOTAL = 10_000;

let orders: InMemoryOrderRepository;
let payments: FakePaymentGateway;
let inventory: FakeInventory;
let couponUsage: FakeCouponUsage;
let transactions: FakeTransactionRunner;
let labels: FakeLabelScheduler;
let notifier: FakeOrderPaidNotifier;
let logger: FakeLogger;
let useCase: HandlePaymentNotice;

beforeEach(() => {
  orders = new InMemoryOrderRepository();
  payments = new FakePaymentGateway();
  inventory = new FakeInventory();
  couponUsage = new FakeCouponUsage();
  transactions = new FakeTransactionRunner([orders, inventory, couponUsage]);
  labels = new FakeLabelScheduler();
  notifier = new FakeOrderPaidNotifier(orders, transactions);
  logger = new FakeLogger();
  useCase = new HandlePaymentNotice({ orders, payments, transactions, inventory, couponUsage, labels, notifier, logger });
  inventory.setStock(ITEM, 2);
  couponUsage.setCoupon(COUPON_ID, 5);
});

const pendingOrder = (overrides: Partial<StoredOrder> = {}) => {
  const order = orders.seed({ items: [ITEM], couponId: COUPON_ID, ...overrides });
  if (overrides.paymentCheckoutId === undefined) orders.byId(order.id).paymentCheckoutId = `chk_${order.id}`;
  return orders.byId(order.id);
};

const notice = (signal: PaymentNotice['signal'], order: StoredOrder): PaymentNotice => ({
  signal,
  checkoutId: order.paymentCheckoutId,
  orderId: order.id,
});

const send = (signal: PaymentNotice['signal'], order: StoredOrder) => useCase.execute(notice(signal, order));

async function paidOrder(overrides: Partial<StoredOrder> = {}) {
  const order = pendingOrder(overrides);
  payments.setSnapshot(order.paymentCheckoutId!, TOTAL);
  await send('paid', order);
  return order;
}

describe('avisos sem efeito', () => {
  it('ASA-16: aviso ignorado nao consulta o repositorio nem o Asaas', async () => {
    const order = pendingOrder();
    const find = vi.spyOn(orders, 'findByCheckout');

    const result = await send('ignored', order);

    expect(result).toEqual({ handled: false, updated: false });
    expect(find).not.toHaveBeenCalled();
    expect(payments.snapshotQueries).toEqual([]);
    expect(orders.byId(order.id).paymentStatus).toBe('unpaid');
  });

  it('ASA-16: aviso de checkout sem pedido nao muda nada nem consulta o Asaas', async () => {
    const result = await useCase.execute({ signal: 'paid', checkoutId: 'chk_inexistente', orderId: null });

    expect(result).toEqual({ handled: true, updated: false });
    expect(payments.snapshotQueries).toEqual([]);
    expect(inventory.stockOf(ITEM)).toBe(2);
  });

  it('ASA-14: aviso de pago sem cobranca confirmada mantem o pedido pendente', async () => {
    const order = pendingOrder();
    payments.setSnapshot(order.paymentCheckoutId!, 0);

    const result = await send('paid', order);

    expect(result).toEqual({ handled: true, updated: false, orderId: order.id });
    expect(orders.byId(order.id)).toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid', stockApplied: false });
    expect(inventory.stockOf(ITEM)).toBe(2);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(0);
  });

  it('ASA-17: erro na consulta ao Asaas sobe sem alterar o pedido', async () => {
    const order = pendingOrder();
    payments.snapshotFailure = new PaymentProviderUnavailableError('Asaas GET /payments [503]: ');

    await expect(send('paid', order)).rejects.toBe(payments.snapshotFailure);

    expect(orders.byId(order.id)).toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid', stockApplied: false });
    expect(inventory.stockOf(ITEM)).toBe(2);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(0);
  });
});

describe('ASA-13 e ASA-41: qual checkout consultar', () => {
  it('ASA-13: consulta as cobrancas do checkout e decide pelo que elas mostram, nao pelo sinal', async () => {
    const order = pendingOrder();
    payments.setSnapshot(order.paymentCheckoutId!, TOTAL);

    const result = await send('closed', order);

    expect(payments.snapshotQueries).toEqual([order.paymentCheckoutId]);
    expect(result.updated).toBe(true);
    expect(orders.byId(order.id)).toMatchObject({ status: 'paid', paymentStatus: 'paid' });
  });

  it('ASA-13: consulta as cobrancas com o CPF do pedido', async () => {
    const order = pendingOrder({ customerCpf: '529.982.247-25' });
    payments.setSnapshot(order.paymentCheckoutId!, TOTAL);

    await send('paid', order);

    expect(payments.snapshotCpfs).toEqual(['529.982.247-25']);
  });

  it('ASA-13: pedido sem CPF consulta sem CPF', async () => {
    const order = pendingOrder({ customerCpf: null });

    await send('paid', order);

    expect(payments.snapshotCpfs).toEqual([null]);
  });

  it('ASA-41: pedido achado so pela referencia usa o checkout gravado no pedido', async () => {
    const order = pendingOrder();
    payments.setSnapshot(order.paymentCheckoutId!, TOTAL);

    await useCase.execute({ signal: 'refund', checkoutId: null, orderId: order.id });

    expect(payments.snapshotQueries).toEqual([order.paymentCheckoutId]);
    expect(orders.byId(order.id).paymentStatus).toBe('paid');
  });

  it('ASA-41: pedido sem checkout gravado usa o checkout do aviso', async () => {
    const order = pendingOrder({ paymentCheckoutId: null });
    payments.setSnapshot('chk_do_aviso', TOTAL);

    await useCase.execute({ signal: 'paid', checkoutId: 'chk_do_aviso', orderId: order.id });

    expect(payments.snapshotQueries).toEqual(['chk_do_aviso']);
    expect(orders.byId(order.id).paymentStatus).toBe('paid');
  });

  it('AD-007: o checkout gravado no pedido vale mais que o do aviso', async () => {
    const order = pendingOrder({ paymentCheckoutId: 'chk_A' });
    payments.setSnapshot('chk_B', TOTAL);

    const result = await useCase.execute({ signal: 'paid', checkoutId: 'chk_B', orderId: order.id });

    expect(payments.snapshotQueries).toEqual(['chk_A']);
    expect(result.updated).toBe(false);
    expect(orders.byId(order.id).paymentStatus).toBe('unpaid');
  });

  it('sem checkout no pedido nem no aviso nao consulta o Asaas e nao muda nada', async () => {
    const order = pendingOrder({ paymentCheckoutId: null });

    const result = await useCase.execute({ signal: 'paid', checkoutId: null, orderId: order.id });

    expect(result).toEqual({ handled: true, updated: false, orderId: order.id });
    expect(payments.snapshotQueries).toEqual([]);
    expect(orders.byId(order.id).paymentStatus).toBe('unpaid');
  });
});

describe('pagamento confirmado', () => {
  it.each(['pix', 'card'] as const)(
    'ASA-04/ASA-09/ASA-25/ASA-31: %s pago confirma, baixa estoque, conta o cupom e agenda a etiqueta',
    async (paymentMethod) => {
      const order = pendingOrder({ paymentMethod });
      payments.setSnapshot(order.paymentCheckoutId!, TOTAL);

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
      expect(labels.scheduled).toEqual([order.id]);
      expect(notifier.notified).toEqual([{ orderId: order.id, status: 'paid', needsReview: false, insideTransaction: false }]);
    },
  );

  it('ASA-15: aviso repetido aplica estoque, cupom e etiqueta uma unica vez', async () => {
    const order = await paidOrder();

    const second = await send('paid', order);

    expect(second).toEqual({ handled: true, updated: false, orderId: order.id });
    expect(inventory.stockOf(ITEM)).toBe(1);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(1);
    expect(labels.scheduled).toEqual([order.id]);
    expect(notifier.notified).toHaveLength(1);
  });

  it('ASA-18: valor pago diferente do total fica pago, em revisao com a nota, sem etiqueta', async () => {
    const order = pendingOrder();
    payments.setSnapshot(order.paymentCheckoutId!, TOTAL - 1);

    const result = await send('paid', order);

    expect(result).toEqual({ handled: true, updated: true, orderId: order.id, needsReview: true });
    const saved = orders.byId(order.id);
    expect(saved).toMatchObject({ status: 'paid', paymentStatus: 'paid', needsReview: true });
    expect(saved.notes).toEqual(['Valor pago diferente do total do pedido.']);
    expect(labels.scheduled).toEqual([]);
    expect(notifier.notified).toEqual([{ orderId: order.id, status: 'paid', needsReview: true, insideTransaction: false }]);
  });

  it('ASA-26: sem estoque fica pago, com stockApplied falso, em revisao e sem etiqueta', async () => {
    inventory.setStock(ITEM, 0);
    const order = pendingOrder();
    payments.setSnapshot(order.paymentCheckoutId!, TOTAL);

    const result = await send('paid', order);

    expect(result).toEqual({ handled: true, updated: true, orderId: order.id, needsReview: true });
    const saved = orders.byId(order.id);
    expect(saved).toMatchObject({ status: 'paid', paymentStatus: 'paid', needsReview: true, stockApplied: false });
    expect(saved.notes.join(' ')).toContain('Pagamento confirmado sem estoque suficiente (Anel)');
    expect(inventory.stockOf(ITEM)).toBe(0);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(1);
    expect(labels.scheduled).toEqual([]);
    expect(notifier.notified).toEqual([{ orderId: order.id, status: 'paid', needsReview: true, insideTransaction: false }]);
  });

  it('ASA-25: cupom acima do limite coloca o pedido em revisao sem etiqueta', async () => {
    couponUsage.setCoupon(COUPON_ID, 1, 1);
    const order = pendingOrder();
    payments.setSnapshot(order.paymentCheckoutId!, TOTAL);

    const result = await send('paid', order);

    expect(result.needsReview).toBe(true);
    const saved = orders.byId(order.id);
    expect(saved).toMatchObject({ paymentStatus: 'paid', needsReview: true, stockApplied: true });
    expect(saved.notes.join(' ')).toContain('Cupom usado acima do limite configurado.');
    expect(couponUsage.usage.get(COUPON_ID)).toBe(1);
    expect(labels.scheduled).toEqual([]);
    expect(notifier.notified).toEqual([{ orderId: order.id, status: 'paid', needsReview: true, insideTransaction: false }]);
  });

  it('ASA-30: Pix pago depois de o pedido ser cancelado por expiracao fica pago e baixa o estoque', async () => {
    const order = pendingOrder({ paymentMethod: 'pix' });
    await send('closed', order);
    expect(orders.byId(order.id).status).toBe('canceled');
    payments.setSnapshot(order.paymentCheckoutId!, TOTAL);

    const result = await send('paid', order);

    expect(result.updated).toBe(true);
    expect(orders.byId(order.id)).toMatchObject({ status: 'paid', paymentStatus: 'paid', stockApplied: true });
    expect(inventory.stockOf(ITEM)).toBe(1);
    expect(notifier.notified).toEqual([{ orderId: order.id, status: 'paid', needsReview: false, insideTransaction: false }]);
  });
});

describe('expiracao e cancelamento', () => {
  it('ASA-05/ASA-06: checkout fechado sem cobranca cancela o pedido nao pago', async () => {
    const order = pendingOrder({ paymentMethod: 'pix' });

    const result = await send('closed', order);

    expect(result).toEqual({ handled: true, updated: true, orderId: order.id });
    expect(orders.byId(order.id)).toMatchObject({ status: 'canceled', paymentStatus: 'unpaid' });
    expect(inventory.stockOf(ITEM)).toBe(2);
    expect(notifier.notified).toEqual([]);
  });

  it('ASA-29: checkout fechado para pedido ja pago mantem o pedido pago', async () => {
    const order = await paidOrder();

    const result = await send('closed', order);

    expect(result.updated).toBe(false);
    expect(orders.byId(order.id)).toMatchObject({ status: 'paid', paymentStatus: 'paid' });
    expect(inventory.stockOf(ITEM)).toBe(1);
    expect(notifier.notified).toHaveLength(1);
  });
});

describe('estorno', () => {
  it('ASA-27: estorno igual ao pago devolve o estoque, libera o cupom e marca refunded', async () => {
    const order = await paidOrder();
    payments.setSnapshot(order.paymentCheckoutId!, TOTAL, TOTAL);

    const result = await send('refund', order);

    expect(result).toEqual({ handled: true, updated: true, orderId: order.id });
    expect(orders.byId(order.id)).toMatchObject({ status: 'refunded', paymentStatus: 'refunded', stockApplied: false });
    expect(inventory.stockOf(ITEM)).toBe(2);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(0);
    expect(notifier.notified).toHaveLength(1);
  });

  it('ASA-27: estorno total sem estoque aplicado nao mexe no estoque e libera o cupom', async () => {
    inventory.setStock(ITEM, 0);
    const order = await paidOrder();
    inventory.setStock(ITEM, 3);
    payments.setSnapshot(order.paymentCheckoutId!, TOTAL, TOTAL);

    await send('refund', order);

    expect(inventory.stockOf(ITEM)).toBe(3);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(0);
  });

  it('ASA-15/ASA-27: estorno total repetido devolve o estoque uma unica vez', async () => {
    const order = await paidOrder();
    payments.setSnapshot(order.paymentCheckoutId!, TOTAL, TOTAL);

    await send('refund', order);
    const second = await send('refund', order);

    expect(second.updated).toBe(false);
    expect(inventory.stockOf(ITEM)).toBe(2);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(0);
  });

  it('ASA-28: estorno menor que o pago vira partially_refunded e mantem o estoque baixado', async () => {
    const order = await paidOrder();
    payments.setSnapshot(order.paymentCheckoutId!, TOTAL, 2_000);

    const result = await send('refund', order);

    expect(result.updated).toBe(true);
    expect(orders.byId(order.id)).toMatchObject({ status: 'paid', paymentStatus: 'partially_refunded', stockApplied: true });
    expect(inventory.stockOf(ITEM)).toBe(1);
    expect(couponUsage.usage.get(COUPON_ID)).toBe(1);
  });
});
