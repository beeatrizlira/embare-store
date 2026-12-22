import type { CartItem } from '../../../utils/cart';
import type { Money } from '../domain/money';
import type { NoticeSignal, PaymentSnapshot } from '../domain/payment-reconciliation';
import type { PaymentMethod } from '../domain/payment-method';
import type { OrderStatus, PaymentEventType, PaymentStatus } from '../domain/payment-transitions';
import type { OrderTotals } from '../domain/pricing';

export interface Tx {
  readonly __brand: 'Tx';
}

export interface TransactionRunner {
  run<T>(work: (tx: Tx) => Promise<T>): Promise<T>;
}

export interface PricedLine {
  productId: number;
  variantId: number | null;
  name: string;
  slug?: string;
  variantDescription?: string;
  quantity: number;
  unitPrice: Money;
  lineTotal: Money;
  imageUrl?: string;
}

export interface ProductCatalog {
  price(items: CartItem[]): Promise<PricedLine[]>;
}

export interface CustomerRef {
  email: string;
  userId: number | null;
}

export interface AppliedCoupon {
  couponId: number;
  code: string;
  discount: Money;
}

export interface CouponValidator {
  validate(code: string, subtotal: Money, customer: CustomerRef): Promise<AppliedCoupon>;
}

export interface ShippingQuote {
  serviceId: number;
  name: string;
  carrier: string;
  price: Money;
  deadline: number;
}

export interface ShippingQuoter {
  quote(zipcode: string, items: CartItem[], serviceId: number | null): Promise<ShippingQuote>;
}

export interface Recipient {
  name: string;
  cpf: string;
  email: string;
  phone: string;
  zipcode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface OrderDraft {
  customerEmail: string;
  userId: number | null;
  paymentMethod: PaymentMethod;
  lines: PricedLine[];
  totals: OrderTotals;
  coupon: AppliedCoupon | null;
  shipping: ShippingQuote;
  recipient: Recipient;
}

export interface CreatedOrder {
  id: number;
  orderNumber: string;
  publicToken: string;
}

export interface OrderItemSnapshot {
  productId: number;
  productVariantId: number | null;
  quantity: number;
  productName?: string;
  variantDescription?: string;
}

export interface OrderSnapshot {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  total: Money;
  stockApplied: boolean;
  couponId: number | null;
  paymentCheckoutId: string | null;
  items: OrderItemSnapshot[];
}

export interface PaymentRefs {
  orderId?: number;
  sessionId?: string;
  paymentIntentId?: string;
  customerId?: string;
  paymentMethod?: string;
}

export interface PaymentEvent {
  type: PaymentEventType;
  refs: PaymentRefs;
}

export interface OrderRepository {
  create(draft: OrderDraft): Promise<CreatedOrder>;
  attachSession(id: number, sessionId: string, paymentIntentId: string | null): Promise<void>;
  attachCheckout(id: number, checkoutId: string): Promise<void>;
  cancel(id: number): Promise<void>;
  findByPaymentRefs(refs: PaymentRefs): Promise<OrderSnapshot | null>;
  findBySessionId(sessionId: string): Promise<OrderSnapshot | null>;
  findByCheckout(ref: { checkoutId: string | null; orderId: number | null }): Promise<OrderSnapshot | null>;
  findByPublicToken(token: string): Promise<OrderSnapshot | null>;
  applyTransition(
    id: number,
    event: PaymentEventType,
    refs: PaymentRefs,
    tx?: Tx,
    extra?: { stockApplied?: boolean },
  ): Promise<boolean>;
  flagForReview(id: number, note: string): Promise<void>;
}

export class InsufficientStockError extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = 'InsufficientStockError';
  }
}

export interface Inventory {
  decrease(items: OrderItemSnapshot[], tx: Tx): Promise<void>;
  increase(items: OrderItemSnapshot[], tx: Tx): Promise<void>;
}

export interface CouponUsage {
  register(couponId: number, tx: Tx): Promise<boolean>;
  release(couponId: number, tx: Tx): Promise<void>;
}

export interface SessionLine {
  name: string;
  amount: Money;
  imageUrl?: string;
}

export interface SessionRequest {
  orderId: number;
  method: PaymentMethod;
  customerEmail: string;
  lines: SessionLine[];
}

export interface CreatedSession {
  sessionId: string;
  url: string;
  paymentIntentId: string | null;
}

export interface CheckoutCustomer {
  name: string;
  cpf: string;
  email: string;
  phone: string;
  zipcode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
}

export interface CheckoutRequest {
  orderId: number;
  publicToken: string;
  method: PaymentMethod;
  lines: SessionLine[];
  customer: CheckoutCustomer;
}

export interface CreatedCheckout {
  checkoutId: string;
  url: string;
}

export interface CheckoutOpener {
  createCheckout(input: CheckoutRequest): Promise<CreatedCheckout>;
}

export interface PaymentSnapshotReader {
  fetchPaymentSnapshot(checkoutId: string): Promise<PaymentSnapshot>;
}

export interface PaymentNotice {
  signal: NoticeSignal | 'ignored';
  checkoutId: string | null;
  orderId: number | null;
}

export class InvalidWebhookTokenError extends Error {
  constructor() {
    super('Token do webhook inválido.');
    this.name = 'InvalidWebhookTokenError';
  }
}

export class InvalidWebhookSignatureError extends Error {
  constructor() {
    super('Assinatura do webhook invalida.');
    this.name = 'InvalidWebhookSignatureError';
  }
}

export class PaymentProviderRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentProviderRejectedError';
  }
}

export class PaymentProviderUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentProviderUnavailableError';
  }
}

export interface PaymentGateway {
  createSession(input: SessionRequest): Promise<CreatedSession>;
  parseWebhook(rawBody: Buffer | string, signature: string): PaymentEvent;
}

export interface LabelScheduler {
  schedule(orderId: number): void;
}

export interface Logger {
  warn(message: string): void;
  error(message: string, error?: unknown): void;
}
