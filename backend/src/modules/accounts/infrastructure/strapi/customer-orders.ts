import type { Core } from '@strapi/strapi';
import type { CustomerOrders, OrderOwner } from '../../application/ports';
import {
  toOrderDetail,
  toOrderSummary,
  type CustomerOrderDetail,
  type CustomerOrderSummary,
} from '../../domain/customer-order-view';

const ORDER_UID = 'api::pedido.pedido';
const SUMMARY_FIELDS = ['id', 'orderNumber', 'createdAt', 'status', 'total'];
const DETAIL_FIELDS = [
  ...SUMMARY_FIELDS,
  'paymentMethod',
  'subtotal',
  'couponCode',
  'discountTotal',
  'pixDiscount',
  'shippingTotal',
  'shipping_service',
  'shipping_carrier',
  'shipping_deadline',
  'shipping_tracking_code',
  'recipient_address',
];
const ITEM_FIELDS = ['productName', 'variantDescription', 'quantity', 'lineTotal'];

function ownedBy({ userId, email }: OrderOwner) {
  return {
    $or: [{ cliente: { user: { id: userId } } }, { cliente: { id: { $null: true } }, customerEmail: { $eqi: email } }],
  };
}

export class StrapiCustomerOrders implements CustomerOrders {
  constructor(private readonly strapi: Core.Strapi) {}

  private orders() {
    return this.strapi.db.query(ORDER_UID as any);
  }

  async list(owner: OrderOwner, page: number, pageSize: number): Promise<{ rows: CustomerOrderSummary[]; total: number }> {
    const where = ownedBy(owner);
    const [rows, total] = await Promise.all([
      this.orders().findMany({
        where,
        select: SUMMARY_FIELDS,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        offset: (page - 1) * pageSize,
        limit: pageSize,
      }),
      this.orders().count({ where }),
    ]);
    return { rows: rows.map(toOrderSummary), total: Number(total) };
  }

  async findByNumber(owner: OrderOwner, orderNumber: string): Promise<CustomerOrderDetail | null> {
    const row = await this.orders().findOne({
      where: { $and: [ownedBy(owner), { orderNumber }] },
      select: DETAIL_FIELDS,
      populate: { items: { select: ITEM_FIELDS } },
    });
    return row ? toOrderDetail(row) : null;
  }
}
