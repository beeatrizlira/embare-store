import type { CartItem } from '../../../../utils/cart';
import { Money } from '../../domain/money';
import type { PaymentSnapshot } from '../../domain/payment-reconciliation';
import type { PaymentEventType } from '../../domain/payment-transitions';
import { transitionFor } from '../../domain/payment-transitions';
import {
  InsufficientStockError,
  type AppliedCoupon,
  type CheckoutOpener,
  type CheckoutRequest,
  type CouponUsage,
  type CouponValidator,
  type CreatedCheckout,
  type CreatedOrder,
  type CustomerRef,
  type Inventory,
  type LabelScheduler,
  type Logger,
  type OrderDraft,
  type OrderItemSnapshot,
  type OrderRepository,
  type OrderSnapshot,
  type PaymentSnapshotReader,
  type PaymentRefs,
  type PricedLine,
  type ProductCatalog,
  type ShippingQuote,
  type ShippingQuoter,
  type TransactionRunner,
  type Tx,
} from '../ports';

interface Snapshottable {
  snapshot(): unknown;
  restore(state: unknown): void;
}

export interface StoredOrder extends OrderSnapshot {
  draft: OrderDraft | null;
  publicToken: string;
  sessionId: string | null;
  paymentIntentId: string | null;
  needsReview: boolean;
  notes: string[];
  refs: PaymentRefs;
}

function copyOrder(order: StoredOrder): StoredOrder {
  return {
    ...order,
    total: Money.fromCents(order.total.cents),
    items: order.items.map((item) => ({ ...item })),
    notes: [...order.notes],
    refs: { ...order.refs },
  };
}

export class InMemoryOrderRepository implements OrderRepository, Snapshottable {
  orders: StoredOrder[] = [];
  private nextId = 1;

  seed(order: Partial<StoredOrder> & { items: OrderItemSnapshot[] }): StoredOrder {
    const id = this.nextId++;
    const stored: StoredOrder = {
      id,
      orderNumber: `PED-${id}`,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentMethod: 'card',
      total: Money.fromCents(10_000),
      stockApplied: false,
      couponId: null,
      paymentCheckoutId: null,
      publicToken: `token-publico-${String(id).padStart(8, '0')}`,
      draft: null,
      sessionId: `cs_test_${id}`,
      paymentIntentId: null,
      needsReview: false,
      notes: [],
      refs: {},
      ...order,
    };
    this.orders.push(stored);
    return stored;
  }

  byId(id: number): StoredOrder {
    const order = this.orders.find((candidate) => candidate.id === id);
    if (!order) throw new Error(`Pedido ${id} inexistente no fake.`);
    return order;
  }

  async create(draft: OrderDraft): Promise<CreatedOrder> {
    const order = this.seed({
      draft,
      paymentMethod: draft.paymentMethod,
      total: draft.totals.total,
      couponId: draft.coupon?.couponId ?? null,
      sessionId: null,
      items: draft.lines.map((line) => ({
        productId: line.productId,
        productVariantId: line.variantId,
        quantity: line.quantity,
        productName: line.name,
      })),
    });
    return { id: order.id, orderNumber: order.orderNumber, publicToken: order.publicToken };
  }

  async attachSession(id: number, sessionId: string, paymentIntentId: string | null): Promise<void> {
    const order = this.byId(id);
    order.sessionId = sessionId;
    order.paymentIntentId = paymentIntentId;
  }

  async attachCheckout(id: number, checkoutId: string): Promise<void> {
    this.byId(id).paymentCheckoutId = checkoutId;
  }

  async cancel(id: number): Promise<void> {
    this.byId(id).status = 'canceled';
  }

  async findByCheckout(ref: { checkoutId: string | null; orderId: number | null }): Promise<OrderSnapshot | null> {
    const order =
      (ref.checkoutId !== null && this.orders.find((candidate) => candidate.paymentCheckoutId === ref.checkoutId)) ||
      (ref.orderId !== null && this.orders.find((candidate) => candidate.id === ref.orderId)) ||
      null;
    return order ? copyOrder(order) : null;
  }

  async findByPublicToken(token: string): Promise<OrderSnapshot | null> {
    const order = this.orders.find((candidate) => candidate.publicToken === token);
    return order ? copyOrder(order) : null;
  }

  async findByPaymentRefs(refs: PaymentRefs): Promise<OrderSnapshot | null> {
    const order = this.orders.find(
      (candidate) =>
        (refs.orderId !== undefined && candidate.id === refs.orderId) ||
        (refs.sessionId !== undefined && candidate.sessionId === refs.sessionId),
    );
    return order ? copyOrder(order) : null;
  }

  async findBySessionId(sessionId: string): Promise<OrderSnapshot | null> {
    const order = this.orders.find((candidate) => candidate.sessionId === sessionId);
    return order ? copyOrder(order) : null;
  }

  async applyTransition(
    id: number,
    event: PaymentEventType,
    refs: PaymentRefs,
    _tx?: Tx,
    extra?: { stockApplied?: boolean },
  ): Promise<boolean> {
    const transition = transitionFor(event);
    const order = this.byId(id);
    if (!transition || !transition.from.includes(order.paymentStatus)) return false;
    Object.assign(order, transition.to);
    if (extra?.stockApplied !== undefined) order.stockApplied = extra.stockApplied;
    order.refs = { ...order.refs, ...refs };
    return true;
  }

  async flagForReview(id: number, note: string): Promise<void> {
    const order = this.byId(id);
    order.needsReview = true;
    order.notes.push(note);
  }

  snapshot(): unknown {
    return { orders: this.orders.map(copyOrder), nextId: this.nextId };
  }

  restore(state: unknown): void {
    const saved = state as { orders: StoredOrder[]; nextId: number };
    this.orders = saved.orders.map(copyOrder);
    this.nextId = saved.nextId;
  }
}

export class FakeTransactionRunner implements TransactionRunner {
  transactions = 0;

  constructor(private readonly participants: Snapshottable[]) {}

  async run<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    this.transactions += 1;
    const saved = this.participants.map((participant) => participant.snapshot());
    try {
      return await work({ __brand: 'Tx' });
    } catch (error) {
      this.participants.forEach((participant, index) => participant.restore(saved[index]));
      throw error;
    }
  }
}

const stockKey = (item: { productId: number; productVariantId: number | null }) =>
  item.productVariantId ? `v${item.productVariantId}` : `p${item.productId}`;

export class FakeInventory implements Inventory, Snapshottable {
  stock = new Map<string, number>();

  setStock(item: { productId: number; productVariantId?: number | null }, quantity: number) {
    this.stock.set(stockKey({ productId: item.productId, productVariantId: item.productVariantId ?? null }), quantity);
  }

  stockOf(item: { productId: number; productVariantId?: number | null }): number | undefined {
    return this.stock.get(stockKey({ productId: item.productId, productVariantId: item.productVariantId ?? null }));
  }

  async decrease(items: OrderItemSnapshot[]): Promise<void> {
    const short = items.filter((item) => {
      const available = this.stock.get(stockKey(item));
      return available !== undefined && available < item.quantity;
    });
    if (short.length > 0) {
      throw new InsufficientStockError(short.map((item) => item.productName ?? `item ${item.productId}`).join('; '));
    }
    for (const item of items) {
      const available = this.stock.get(stockKey(item));
      if (available !== undefined) this.stock.set(stockKey(item), available - item.quantity);
    }
  }

  async increase(items: OrderItemSnapshot[]): Promise<void> {
    for (const item of items) {
      const available = this.stock.get(stockKey(item));
      if (available !== undefined) this.stock.set(stockKey(item), available + item.quantity);
    }
  }

  snapshot(): unknown {
    return new Map(this.stock);
  }

  restore(state: unknown): void {
    this.stock = new Map(state as Map<string, number>);
  }
}

export class FakeCouponUsage implements CouponUsage, Snapshottable {
  usage = new Map<number, number>();
  limits = new Map<number, number | null>();

  setCoupon(couponId: number, limit: number | null, used = 0) {
    this.limits.set(couponId, limit);
    this.usage.set(couponId, used);
  }

  async register(couponId: number): Promise<boolean> {
    const used = this.usage.get(couponId) ?? 0;
    const limit = this.limits.get(couponId) ?? null;
    if (limit !== null && used >= limit) return false;
    this.usage.set(couponId, used + 1);
    return true;
  }

  async release(couponId: number): Promise<void> {
    const used = this.usage.get(couponId) ?? 0;
    if (used > 0) this.usage.set(couponId, used - 1);
  }

  snapshot(): unknown {
    return new Map(this.usage);
  }

  restore(state: unknown): void {
    this.usage = new Map(state as Map<number, number>);
  }
}

export class FakeCatalog implements ProductCatalog {
  private products = new Map<number, { name: string; unitPrice: Money }>();

  add(productId: number, name: string, unitPriceCents: number) {
    this.products.set(productId, { name, unitPrice: Money.fromCents(unitPriceCents) });
  }

  async price(items: CartItem[]): Promise<PricedLine[]> {
    return items.map((item) => {
      const product = this.products.get(item.productId);
      if (!product) throw new Error(`Produto ${item.productId} nao encontrado.`);
      return {
        productId: item.productId,
        variantId: item.productVariantId,
        name: product.name,
        quantity: item.quantity,
        unitPrice: product.unitPrice,
        lineTotal: Money.fromCents(product.unitPrice.cents * item.quantity),
      };
    });
  }
}

export class FakeCouponValidator implements CouponValidator {
  private coupons = new Map<string, AppliedCoupon>();
  calls: Array<{ code: string; subtotal: Money; customer: CustomerRef }> = [];

  add(code: string, couponId: number, discountCents: number) {
    this.coupons.set(code, { couponId, code, discount: Money.fromCents(discountCents) });
  }

  async validate(code: string, subtotal: Money, customer: CustomerRef): Promise<AppliedCoupon> {
    this.calls.push({ code, subtotal, customer });
    const coupon = this.coupons.get(code);
    if (!coupon) throw new Error('Cupom nao encontrado.');
    return coupon;
  }
}

export class FakeShippingQuoter implements ShippingQuoter {
  quoteResult: ShippingQuote = {
    serviceId: 1,
    name: 'PAC',
    carrier: 'Correios',
    price: Money.fromCents(1_500),
    deadline: 5,
  };
  calls: Array<{ zipcode: string; items: CartItem[]; serviceId: number | null }> = [];

  async quote(zipcode: string, items: CartItem[], serviceId: number | null): Promise<ShippingQuote> {
    this.calls.push({ zipcode, items, serviceId });
    return this.quoteResult;
  }
}

export class FakePaymentGateway implements CheckoutOpener, PaymentSnapshotReader {
  requests: CheckoutRequest[] = [];
  failure: Error | null = null;
  snapshots = new Map<string, PaymentSnapshot>();
  snapshotQueries: string[] = [];
  snapshotFailure: Error | null = null;

  setSnapshot(checkoutId: string, capturedCents: number, refundedCents = 0) {
    this.snapshots.set(checkoutId, {
      captured: Money.fromCents(capturedCents),
      refunded: Money.fromCents(refundedCents),
    });
  }

  async fetchPaymentSnapshot(checkoutId: string): Promise<PaymentSnapshot> {
    this.snapshotQueries.push(checkoutId);
    if (this.snapshotFailure) throw this.snapshotFailure;
    return this.snapshots.get(checkoutId) ?? { captured: Money.zero(), refunded: Money.zero() };
  }

  async createCheckout(input: CheckoutRequest): Promise<CreatedCheckout> {
    this.requests.push(input);
    if (this.failure) throw this.failure;
    return {
      checkoutId: `chk_fake${this.requests.length}`,
      url: `https://asaas.test/checkout/${this.requests.length}`,
    };
  }
}

export class FakeLabelScheduler implements LabelScheduler {
  scheduled: number[] = [];

  schedule(orderId: number): void {
    this.scheduled.push(orderId);
  }
}

export class FakeLogger implements Logger {
  warnings: string[] = [];
  errors: Array<{ message: string; error?: unknown }> = [];

  warn(message: string): void {
    this.warnings.push(message);
  }

  error(message: string, error?: unknown): void {
    this.errors.push({ message, error });
  }
}
