export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'canceled'
  | 'payment_failed'
  | 'refunded';

export type PaymentStatus = 'unpaid' | 'paid' | 'partially_refunded' | 'refunded' | 'failed';

export type PaymentMethod = 'pix' | 'card';

export type OrderAction = 'generateLabel' | 'ship' | 'deliver' | 'markReviewed' | 'cancel';

export interface OrderSummary {
  id: number;
  orderNumber: string;
  createdAt: string;
  customerName: string | null;
  customerEmail: string;
  total: number;
  paymentMethod: PaymentMethod | null;
  status: OrderStatus;
  needsReview: boolean;
}

export interface Pagination {
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
}

export interface OrderListResponse {
  data: OrderSummary[];
  meta: { pagination: Pagination };
}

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

export interface OrderDetailResponse {
  data: OrderDetail;
}
