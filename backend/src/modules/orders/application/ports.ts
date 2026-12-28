import type { LabelStage } from '../domain/errors';
import type { RemoteLabelState } from '../domain/label-plan';
import type { OrderGuard, OrderStatus, PaymentStatus } from '../domain/order-actions';

export type PaymentMethod = 'pix' | 'card';

export interface OrderListQuery {
  status: OrderStatus | null;
  needsReview: boolean;
  search: string;
  page: number;
  pageSize: number;
}

export interface OrderListRow {
  id: number;
  orderNumber: string;
  createdAt: string;
  customerName: string | null;
  recipientName: string | null;
  customerEmail: string;
  total: number;
  paymentMethod: PaymentMethod | null;
  status: OrderStatus;
  needsReview: boolean;
}

export interface OrderItemRecord {
  productId: number | null;
  productName: string;
  variantDescription: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  customerName: string | null;
  customerEmail: string;
  createdAt: string;
  paidAt: string | null;
  canceledAt: string | null;
  items: OrderItemRecord[];
  subtotal: number;
  couponCode: string | null;
  discountTotal: number;
  pixDiscount: number;
  shippingTotal: number;
  total: number;
  shippingServiceId: number | null;
  shippingService: string | null;
  shippingCarrier: string | null;
  shippingDeadline: number | null;
  trackingCode: string | null;
  labelUrl: string | null;
  cartId: string | null;
  recipient: unknown;
  needsReview: boolean;
  notes: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
}

export interface OrderChange {
  status?: OrderStatus;
  trackingCode?: string;
  canceledAt?: Date;
  needsReview?: false;
  reviewedAt?: Date;
  reviewedBy?: string;
}

export interface AdminOrderRepository {
  list(query: OrderListQuery): Promise<{ rows: OrderListRow[]; total: number }>;
  findById(id: number): Promise<OrderRecord | null>;
  updateIf(id: number, guard: OrderGuard, change: OrderChange): Promise<boolean>;
  claimLabel(id: number, now: Date, staleBefore: Date): Promise<boolean>;
  saveLabelCart(id: number, cartId: string): Promise<void>;
  saveLabelUrl(id: number, url: string): Promise<void>;
  releaseLabel(id: number, lockedAt: Date): Promise<void>;
}

export interface LabelOrder {
  orderId: number;
  orderNumber: string;
  serviceId: number;
  recipient: Record<string, unknown>;
  items: Array<{ productId: number; quantity: number; unitPrice: number }>;
}

export interface LabelProvider {
  createCart(order: LabelOrder): Promise<string>;
  findCart(cartId: string): Promise<RemoteLabelState | null>;
  purchase(cartId: string): Promise<void>;
  generate(cartId: string): Promise<void>;
  print(cartId: string): Promise<string>;
}

export class LabelProviderError extends Error {
  constructor(
    readonly stage: LabelStage,
    readonly httpStatus: number | null,
  ) {
    super(`Melhor Envio falhou na etapa ${stage}${httpStatus === null ? '' : ` (HTTP ${httpStatus})`}.`);
    this.name = 'LabelProviderError';
  }
}

export class LabelProductsIncompleteError extends Error {
  constructor() {
    super('Produto sem peso ou medidas para a etiqueta.');
    this.name = 'LabelProductsIncompleteError';
  }
}

export interface Clock {
  now(): Date;
}

export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string, error?: unknown): void;
}

export interface AdminActor {
  id: number;
  name: string;
}
