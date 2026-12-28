import { ActionNotAllowedError, InvalidOrderInputError, OrderChangedError, OrderNotFoundError } from '../domain/errors';
import { guardFor, normalizeTrackingCode, refusalFor, type OrderAction } from '../domain/order-actions';
import { toOrderDetail, type OrderDetail } from './get-order-detail';
import type { AdminActor, AdminOrderRepository, Clock, Logger, OrderChange, OrderRecord } from './ports';

export type StatusAction = Extract<OrderAction, 'ship' | 'deliver' | 'cancel' | 'markReviewed'>;

export interface ChangeOrderStatusInput {
  orderId: number;
  action: StatusAction;
  trackingCode?: unknown;
  actor: AdminActor;
}

export interface ChangeOrderStatusDeps {
  orders: AdminOrderRepository;
  clock: Clock;
  logger: Logger;
}

export function adminDisplayName(user: {
  id: number;
  firstname?: string | null;
  lastname?: string | null;
  email?: string | null;
}): string {
  const name = [user.firstname, user.lastname]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' ');
  return name || (user.email ?? '').trim() || `admin ${user.id}`;
}

export class ChangeOrderStatus {
  constructor(private readonly deps: ChangeOrderStatusDeps) {}

  async execute(input: ChangeOrderStatusInput): Promise<OrderDetail> {
    const { orders, logger } = this.deps;
    const record = await this.load(input.orderId);

    const refusal = refusalFor(input.action, {
      status: record.status,
      paymentStatus: record.paymentStatus,
      needsReview: record.needsReview,
      hasLabel: Boolean(record.labelUrl),
    });
    if (refusal) throw new ActionNotAllowedError(refusal);

    const change = this.changeFor(input);
    if (!(await orders.updateIf(record.id, guardFor(input.action), change))) {
      throw new OrderChangedError();
    }

    logger.info(`[pedidos-admin] pedido ${record.id}: ${input.action} por admin ${input.actor.id}`);
    return toOrderDetail(await this.load(record.id));
  }

  private async load(orderId: number): Promise<OrderRecord> {
    const record = await this.deps.orders.findById(orderId);
    if (!record) throw new OrderNotFoundError();
    return record;
  }

  private changeFor(input: ChangeOrderStatusInput): OrderChange {
    const now = this.deps.clock.now();
    switch (input.action) {
      case 'ship': {
        const tracking = normalizeTrackingCode(input.trackingCode);
        if ('message' in tracking) throw new InvalidOrderInputError(tracking.message);
        return { status: 'shipped', trackingCode: tracking.code };
      }
      case 'deliver':
        return { status: 'delivered' };
      case 'cancel':
        return { status: 'canceled', canceledAt: now };
      case 'markReviewed':
        return { needsReview: false, reviewedAt: now, reviewedBy: input.actor.name };
    }
  }
}
