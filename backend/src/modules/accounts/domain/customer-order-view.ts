import type { OrderStatus } from '../../orders/domain/order-actions';
import { formatAddressLines } from '../../orders/domain/shipping-address';

export type CustomerPaymentMethod = 'pix' | 'card';

export interface CustomerOrderSummary {
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  total: number;
}

export interface CustomerOrderItem {
  productName: string;
  variantDescription: string | null;
  quantity: number;
  lineTotal: number;
}

export interface CustomerOrderDetail extends CustomerOrderSummary {
  paymentMethod: CustomerPaymentMethod | null;
  items: CustomerOrderItem[];
  subtotal: number;
  couponCode: string | null;
  couponDiscount: number;
  pixDiscount: number;
  shippingTotal: number;
  addressLines: string[];
  shippingService: string | null;
  shippingCarrier: string | null;
  shippingDeadline: number | null;
  trackingCode: string | null;
}

export type CustomerOrderRow = Record<string, unknown>;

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

function paymentMethod(value: unknown): CustomerPaymentMethod | null {
  return value === 'pix' || value === 'card' ? value : null;
}

function toItem(raw: unknown): CustomerOrderItem {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    productName: String(item.productName ?? ''),
    variantDescription: text(item.variantDescription),
    quantity: Number(item.quantity),
    lineTotal: amount(item.lineTotal),
  };
}

export function toOrderSummary(row: CustomerOrderRow): CustomerOrderSummary {
  return {
    orderNumber: String(row.orderNumber),
    createdAt: new Date(row.createdAt as string | Date).toISOString(),
    status: row.status as OrderStatus,
    total: amount(row.total),
  };
}

export function toOrderDetail(row: CustomerOrderRow): CustomerOrderDetail {
  return {
    ...toOrderSummary(row),
    paymentMethod: paymentMethod(row.paymentMethod),
    items: Array.isArray(row.items) ? row.items.map(toItem) : [],
    subtotal: amount(row.subtotal),
    couponCode: text(row.couponCode),
    couponDiscount: amount(row.discountTotal),
    pixDiscount: amount(row.pixDiscount),
    shippingTotal: amount(row.shippingTotal),
    addressLines: formatAddressLines(row.recipient_address),
    shippingService: text(row.shipping_service),
    shippingCarrier: text(row.shipping_carrier),
    shippingDeadline: optionalInteger(row.shipping_deadline),
    trackingCode: text(row.shipping_tracking_code),
  };
}
