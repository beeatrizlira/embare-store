import {
  InsufficientStockError,
  type CouponUsage,
  type Inventory,
  type LabelScheduler,
  type Logger,
  type OrderRepository,
  type OrderSnapshot,
  type PaymentEvent,
  type TransactionRunner,
} from './ports';

export interface HandlePaymentEventResult {
  handled: boolean;
  updated: boolean;
  orderId?: number;
  needsReview?: boolean;
}

export interface HandlePaymentEventDeps {
  orders: OrderRepository;
  transactions: TransactionRunner;
  inventory: Inventory;
  couponUsage: CouponUsage;
  labels: LabelScheduler;
  logger: Logger;
}

export class HandlePaymentEvent {
  constructor(private readonly deps: HandlePaymentEventDeps) {}

  async execute(event: PaymentEvent): Promise<HandlePaymentEventResult> {
    if (event.type === 'ignored') return { handled: false, updated: false };
    if (event.type === 'pending') return { handled: true, updated: false };

    const order = await this.deps.orders.findByPaymentRefs(event.refs);
    if (!order) return { handled: true, updated: false };

    switch (event.type) {
      case 'paid':
        return this.confirm(order, event);
      case 'refunded':
        return this.refund(order, event);
      default: {
        const updated = await this.deps.orders.applyTransition(order.id, event.type, event.refs);
        return { handled: true, updated, orderId: order.id };
      }
    }
  }

  private async confirm(order: OrderSnapshot, event: PaymentEvent): Promise<HandlePaymentEventResult> {
    const { orders, transactions, inventory, couponUsage } = this.deps;
    const reviewNotes: string[] = [];
    let claimed: boolean;

    try {
      claimed = await transactions.run(async (tx) => {
        if (!(await orders.applyTransition(order.id, 'paid', event.refs, tx, { stockApplied: true }))) {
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
        if (!(await orders.applyTransition(order.id, 'paid', event.refs, tx, { stockApplied: false }))) {
          return false;
        }
        if (order.couponId) await couponUsage.register(order.couponId, tx);
        return true;
      });
    }

    if (!claimed) return { handled: true, updated: false, orderId: order.id };

    if (reviewNotes.length > 0) {
      const note = reviewNotes.join(' ');
      await orders.flagForReview(order.id, note);
      this.deps.logger.warn(`[pedido ${order.id}] precisa de revisao: ${note}`);
      return { handled: true, updated: true, orderId: order.id, needsReview: true };
    }

    this.deps.labels.schedule(order.id);
    return { handled: true, updated: true, orderId: order.id, needsReview: false };
  }

  private async refund(order: OrderSnapshot, event: PaymentEvent): Promise<HandlePaymentEventResult> {
    const { orders, transactions, inventory, couponUsage } = this.deps;

    const updated = await transactions.run(async (tx) => {
      if (!(await orders.applyTransition(order.id, 'refunded', event.refs, tx, { stockApplied: false }))) {
        return false;
      }
      if (order.stockApplied) await inventory.increase(order.items, tx);
      if (order.couponId) await couponUsage.release(order.couponId, tx);
      return true;
    });

    return { handled: true, updated, orderId: order.id };
  }
}
