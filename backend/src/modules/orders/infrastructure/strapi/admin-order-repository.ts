import type { Core } from '@strapi/strapi';
import { guardFor, type OrderGuard } from '../../domain/order-actions';
import type {
  AdminOrderRepository,
  OrderChange,
  OrderListQuery,
  OrderListRow,
  OrderRecord,
} from '../../application/ports';

const ORDER_UID = 'api::pedido.pedido';

type Row = Record<string, any>;

const LIST_FIELDS = [
  'id',
  'orderNumber',
  'createdAt',
  'customerName',
  'customerEmail',
  'total',
  'paymentMethod',
  'status',
  'needsReview',
  'recipient_address',
];

function toIso(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  return new Date(value as string).toISOString();
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function amount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function optionalInteger(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function nonEmpty(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

const WITHOUT_LABEL: Row = { $or: [{ melhor_envio_label_url: { $null: true } }, { melhor_envio_label_url: '' }] };

function guardWhere(id: number, guard: OrderGuard, extra: Row[] = []): Row {
  const conditions: Row[] = [{ id }];
  if (guard.statuses) conditions.push({ status: { $in: guard.statuses } });
  if (guard.paymentStatuses) conditions.push({ paymentStatus: { $in: guard.paymentStatuses } });
  if (guard.needsReview) conditions.push({ needsReview: true });
  if (guard.withoutLabel) conditions.push(WITHOUT_LABEL);
  return { $and: [...conditions, ...extra] };
}

function toRecord(row: Row): OrderRecord {
  const items: Row[] = Array.isArray(row.items) ? row.items : [];
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    status: row.status,
    paymentStatus: row.paymentStatus,
    paymentMethod: row.paymentMethod ?? null,
    customerName: text(row.customerName),
    customerEmail: row.customerEmail,
    createdAt: toIso(row.createdAt) as string,
    paidAt: toIso(row.paidAt),
    canceledAt: toIso(row.canceledAt),
    items: items.map((item) => ({
      productId: optionalInteger(item.productId),
      productName: String(item.productName ?? ''),
      variantDescription: text(item.variantDescription),
      quantity: Number(item.quantity),
      unitPrice: amount(item.unitPrice),
      lineTotal: amount(item.lineTotal),
    })),
    subtotal: amount(row.subtotal),
    couponCode: text(row.couponCode),
    discountTotal: amount(row.discountTotal),
    pixDiscount: amount(row.pixDiscount),
    shippingTotal: amount(row.shippingTotal),
    total: amount(row.total),
    shippingServiceId: optionalInteger(row.shipping_service_id),
    shippingService: text(row.shipping_service),
    shippingCarrier: text(row.shipping_carrier),
    shippingDeadline: optionalInteger(row.shipping_deadline),
    trackingCode: text(row.shipping_tracking_code),
    labelUrl: nonEmpty(row.melhor_envio_label_url),
    cartId: text(row.melhor_envio_cart_id),
    recipient: row.recipient_address ?? null,
    needsReview: Boolean(row.needsReview),
    notes: text(row.notes),
    reviewedAt: toIso(row.reviewedAt),
    reviewedBy: text(row.reviewedBy),
  };
}

export class StrapiAdminOrderRepository implements AdminOrderRepository {
  constructor(private readonly strapi: Core.Strapi) {}

  private get orders() {
    return this.strapi.db.query(ORDER_UID as any);
  }

  async list(query: OrderListQuery): Promise<{ rows: OrderListRow[]; total: number }> {
    const where: Row = {};
    if (query.status) where.status = query.status;
    if (query.needsReview) where.needsReview = true;
    if (query.search) {
      where.$or = ['orderNumber', 'customerName', 'customerEmail'].map((field) => ({
        [field]: { $containsi: query.search },
      }));
    }

    const [rows, total] = await Promise.all([
      this.orders.findMany({
        where,
        select: LIST_FIELDS,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        offset: (query.page - 1) * query.pageSize,
        limit: query.pageSize,
      }) as Promise<Row[]>,
      this.orders.count({ where }),
    ]);

    return {
      total: Number(total),
      rows: rows.map((row) => ({
        id: row.id,
        orderNumber: row.orderNumber,
        createdAt: toIso(row.createdAt) as string,
        customerName: text(row.customerName),
        recipientName: text(row.recipient_address?.name),
        customerEmail: row.customerEmail,
        total: amount(row.total),
        paymentMethod: row.paymentMethod ?? null,
        status: row.status,
        needsReview: Boolean(row.needsReview),
      })),
    };
  }

  async findById(id: number): Promise<OrderRecord | null> {
    const row = (await this.orders.findOne({ where: { id }, populate: { items: true } })) as Row | null;
    return row ? toRecord(row) : null;
  }

  async updateIf(id: number, guard: OrderGuard, change: OrderChange): Promise<boolean> {
    const data: Row = {};
    if (change.status !== undefined) data.status = change.status;
    if (change.trackingCode !== undefined) data.shipping_tracking_code = change.trackingCode;
    if (change.canceledAt !== undefined) data.canceledAt = change.canceledAt;
    if (change.needsReview !== undefined) data.needsReview = change.needsReview;
    if (change.reviewedAt !== undefined) data.reviewedAt = change.reviewedAt;
    if (change.reviewedBy !== undefined) data.reviewedBy = change.reviewedBy;

    const { count } = await this.orders.updateMany({ where: guardWhere(id, guard), data });
    return count > 0;
  }

  async claimLabel(id: number, now: Date, staleBefore: Date): Promise<boolean> {
    const where = guardWhere(id, guardFor('generateLabel'), [
      { $or: [{ melhor_envio_lock_at: { $null: true } }, { melhor_envio_lock_at: { $lte: staleBefore } }] },
    ]);
    const { count } = await this.orders.updateMany({ where, data: { melhor_envio_lock_at: now } });
    return count > 0;
  }

  async saveLabelCart(id: number, cartId: string): Promise<void> {
    await this.orders.updateMany({ where: { id }, data: { melhor_envio_cart_id: cartId } });
  }

  async saveLabelUrl(id: number, url: string): Promise<void> {
    await this.orders.updateMany({ where: { id }, data: { melhor_envio_label_url: url } });
  }

  async releaseLabel(id: number, lockedAt: Date): Promise<void> {
    await this.orders.updateMany({ where: { id, melhor_envio_lock_at: lockedAt }, data: { melhor_envio_lock_at: null } });
  }
}
