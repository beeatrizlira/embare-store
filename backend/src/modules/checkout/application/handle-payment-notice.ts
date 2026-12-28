import { reconcilePayment, type PaymentSnapshot } from '../domain/payment-reconciliation';
import {
  InsufficientStockError,
  type CouponUsage,
  type Inventory,
  type LabelScheduler,
  type Logger,
  type OrderPaidNotifier,
  type OrderRepository,
  type OrderSnapshot,
  type PaymentNotice,
  type PaymentSnapshotReader,
  type TransactionRunner,
} from './ports';

export interface HandlePaymentNoticeResult {
  handled: boolean;
  updated: boolean;
  orderId?: number;
  needsReview?: boolean;
}

export interface HandlePaymentNoticeDeps {
  orders: OrderRepository;
  payments: PaymentSnapshotReader;
  transactions: TransactionRunner;
  inventory: Inventory;
  couponUsage: CouponUsage;
  labels: LabelScheduler;
  notifier: OrderPaidNotifier;
  logger: Logger;
}

const AMOUNT_MISMATCH_NOTE = 'Valor pago diferente do total do pedido.';

export class HandlePaymentNotice {
  constructor(private readonly deps: HandlePaymentNoticeDeps) {}

  async execute(notice: PaymentNotice): Promise<HandlePaymentNoticeResult> {
    if (notice.signal === 'ignored') return { handled: false, updated: false };

    const order = await this.deps.orders.findByCheckout({ checkoutId: notice.checkoutId, orderId: notice.orderId });
    if (!order) return { handled: true, updated: false };

    const checkoutId = order.paymentCheckoutId ?? notice.checkoutId;
    if (!checkoutId) return { handled: true, updated: false, orderId: order.id };

    const snapshot = await this.deps.payments.fetchPaymentSnapshot(checkoutId, order.customerCpf);
    const event = reconcilePayment(snapshot, notice.signal);

    switch (event) {
      case 'paid':
        return this.confirm(order, snapshot);
      case 'refunded':
        return this.refund(order);
      default: {
        const updated = await this.deps.orders.applyTransition(order.id, event);
        return { handled: true, updated, orderId: order.id };
      }
    }
  }

  private async confirm(order: OrderSnapshot, snapshot: PaymentSnapshot): Promise<HandlePaymentNoticeResult> {
    const { orders, transactions, inventory, couponUsage } = this.deps;
    const reviewNotes: string[] = [];
    let claimed: boolean;

    try {
      claimed = await transactions.run(async (tx) => {
        if (!(await orders.applyTransition(order.id, 'paid', tx, { stockApplied: true }))) {
          return false;
        }
        await inventory.decrease(order.items, tx);
        if (order.couponId && !(await couponUsage.register(order.couponId, tx))) {
          reviewNotes.push('Cupom usado acima do limite configurado.');
        }
        return true;
      });
    } catch (error) {
      if (!(error instanceof InsufficientStockError)) throw error;

      reviewNotes.push(
        `Pagamento confirmado sem estoque suficiente (${error.message}). Verifique a reposicao ou reembolse a cliente.`,
      );
      claimed = await transactions.run(async (tx) => {
        if (!(await orders.applyTransition(order.id, 'paid', tx, { stockApplied: false }))) {
          return false;
        }
        if (order.couponId) await couponUsage.register(order.couponId, tx);
        return true;
      });
    }

    if (!claimed) return { handled: true, updated: false, orderId: order.id };

    if (snapshot.captured.cents !== order.total.cents) reviewNotes.push(AMOUNT_MISMATCH_NOTE);

    if (reviewNotes.length > 0) {
      const note = reviewNotes.join(' ');
      await orders.flagForReview(order.id, note);
      this.deps.logger.warn(`[pedido ${order.id}] precisa de revisao: ${note}`);
      this.deps.notifier.orderPaid(order.id);
      return { handled: true, updated: true, orderId: order.id, needsReview: true };
    }

    this.deps.labels.schedule(order.id);
    this.deps.notifier.orderPaid(order.id);
    return { handled: true, updated: true, orderId: order.id, needsReview: false };
  }

  private async refund(order: OrderSnapshot): Promise<HandlePaymentNoticeResult> {
    const { orders, transactions, inventory, couponUsage } = this.deps;

    const updated = await transactions.run(async (tx) => {
      if (!(await orders.applyTransition(order.id, 'refunded', tx, { stockApplied: false }))) {
        return false;
      }
      if (order.stockApplied) await inventory.increase(order.items, tx);
      if (order.couponId) await couponUsage.release(order.couponId, tx);
      return true;
    });

    return { handled: true, updated, orderId: order.id };
  }
}
