import { OrderNotFoundError } from '../domain/errors';
import { availableActions, type OrderAction, type OrderStatus, type PaymentStatus } from '../domain/order-actions';
import { formatAddressLines } from '../domain/shipping-address';
import type { AdminOrderRepository, OrderRecord, PaymentMethod } from './ports';

export interface OrderDetail {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  customer: { name: string | null; email: string };
  dates: { createdAt: string; paidAt: string | null; canceledAt: string | null };
  items: Array<{
    productName: string;
    variantDescription: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  totals: {
    subtotal: number;
    couponCode: string | null;
    couponDiscount: number;
    pixDiscount: number;
    shipping: number;
    total: number;
  };
  shipping: {
    service: string | null;
    carrier: string | null;
    deadlineDays: number | null;
    trackingCode: string | null;
    labelUrl: string | null;
  };
  addressLines: string[];
  review: { needed: boolean; reason: string | null; reviewedAt: string | null; reviewedBy: string | null };
  actions: OrderAction[];
}

export function toOrderDetail(record: OrderRecord): OrderDetail {
  return {
    id: record.id,
    orderNumber: record.orderNumber,
    status: record.status,
    paymentStatus: record.paymentStatus,
    paymentMethod: record.paymentMethod,
    customer: { name: record.customerName, email: record.customerEmail },
    dates: { createdAt: record.createdAt, paidAt: record.paidAt, canceledAt: record.canceledAt },
    items: record.items.map((item) => ({
      productName: item.productName,
      variantDescription: item.variantDescription,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    })),
    totals: {
      subtotal: record.subtotal,
      couponCode: record.couponCode,
      couponDiscount: record.discountTotal,
      pixDiscount: record.pixDiscount,
      shipping: record.shippingTotal,
      total: record.total,
    },
    shipping: {
      service: record.shippingService,
      carrier: record.shippingCarrier,
      deadlineDays: record.shippingDeadline,
      trackingCode: record.trackingCode,
      labelUrl: record.labelUrl,
    },
    addressLines: formatAddressLines(record.recipient),
    review: {
      needed: record.needsReview,
      reason: record.notes?.trim() || null,
      reviewedAt: record.reviewedAt,
      reviewedBy: record.reviewedBy,
    },
    actions: availableActions({
      status: record.status,
      paymentStatus: record.paymentStatus,
      needsReview: record.needsReview,
      hasLabel: Boolean(record.labelUrl),
    }),
  };
}

export class GetOrderDetail {
  constructor(private readonly deps: { orders: AdminOrderRepository }) {}

  async execute(orderId: number): Promise<OrderDetail> {
    const record = await this.deps.orders.findById(orderId);
    if (!record) throw new OrderNotFoundError();
    return toOrderDetail(record);
  }
}
