import type { LabelStage } from '../../domain/errors';
import type { RemoteLabelState } from '../../domain/label-plan';
import type { OrderGuard } from '../../domain/order-actions';
import {
  LabelProductsIncompleteError,
  LabelProviderError,
  type AdminOrderRepository,
  type Clock,
  type LabelOrder,
  type LabelProvider,
  type Logger,
  type OrderChange,
  type OrderListQuery,
  type OrderListRow,
  type OrderRecord,
} from '../ports';

export const RECIPIENT = {
  name: 'Maria Silva',
  cpf: '12345678909',
  email: 'maria@exemplo.com',
  phone: '11987654321',
  zipcode: '01001000',
  street: 'Rua das Flores',
  number: '123',
  complement: 'Apto 45',
  neighborhood: 'Centro',
  city: 'São Paulo',
  state: 'SP',
};

export interface StoredOrder extends OrderRecord {
  labelLockAt: Date | null;
}

export class InMemoryAdminOrderRepository implements AdminOrderRepository {
  orders: StoredOrder[] = [];
  lastQuery: OrderListQuery | null = null;
  beforeUpdate: ((order: StoredOrder) => void) | null = null;
  claims: Array<{ now: Date; staleBefore: Date }> = [];
  onClaim: ((order: StoredOrder) => void) | null = null;
  private nextId = 1;

  seed(overrides: Partial<StoredOrder> = {}): StoredOrder {
    const id = this.nextId++;
    const order: StoredOrder = {
      id,
      orderNumber: `PED-20261228-${String(id).padStart(6, '0')}`,
      status: 'paid',
      paymentStatus: 'paid',
      paymentMethod: 'pix',
      customerName: 'Maria Silva',
      customerEmail: 'maria@exemplo.com',
      createdAt: new Date(Date.UTC(2026, 11, 1, 12, 0, id)).toISOString(),
      paidAt: '2026-12-01T12:05:00.000Z',
      canceledAt: null,
      items: [
        { productId: 10, productName: 'Anel Lua', variantDescription: 'Prata / 16', quantity: 2, unitPrice: 100, lineTotal: 200 },
      ],
      subtotal: 200,
      couponCode: 'BEMVINDA',
      discountTotal: 20,
      pixDiscount: 9,
      shippingTotal: 15,
      total: 186,
      shippingServiceId: 1,
      shippingService: 'PAC',
      shippingCarrier: 'Correios',
      shippingDeadline: 5,
      trackingCode: null,
      labelUrl: null,
      cartId: null,
      recipient: { ...RECIPIENT },
      needsReview: false,
      notes: null,
      reviewedAt: null,
      reviewedBy: null,
      labelLockAt: null,
      ...overrides,
    };
    this.orders.push(order);
    return order;
  }

  byId(id: number): StoredOrder {
    const order = this.orders.find((candidate) => candidate.id === id);
    if (!order) throw new Error(`pedido ${id} não existe no fake`);
    return order;
  }

  async list(query: OrderListQuery): Promise<{ rows: OrderListRow[]; total: number }> {
    this.lastQuery = query;
    const term = query.search.toLowerCase();
    const matches = this.orders
      .filter((order) => !query.status || order.status === query.status)
      .filter((order) => !query.needsReview || order.needsReview)
      .filter(
        (order) =>
          !term ||
          [order.orderNumber, order.customerName ?? '', order.customerEmail].some((field) =>
            field.toLowerCase().includes(term),
          ),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
    const start = (query.page - 1) * query.pageSize;
    const rows = matches.slice(start, start + query.pageSize).map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      createdAt: order.createdAt,
      customerName: order.customerName,
      recipientName:
        order.recipient && typeof (order.recipient as { name?: unknown }).name === 'string'
          ? (order.recipient as { name: string }).name
          : null,
      customerEmail: order.customerEmail,
      total: order.total,
      paymentMethod: order.paymentMethod,
      status: order.status,
      needsReview: order.needsReview,
    }));
    return { rows, total: matches.length };
  }

  async findById(id: number): Promise<OrderRecord | null> {
    const order = this.orders.find((candidate) => candidate.id === id);
    if (!order) return null;
    const { labelLockAt: _lock, ...record } = order;
    return structuredClone(record);
  }

  async updateIf(id: number, guard: OrderGuard, change: OrderChange): Promise<boolean> {
    const order = this.orders.find((candidate) => candidate.id === id);
    if (!order) return false;
    this.beforeUpdate?.(order);
    if (guard.statuses && !guard.statuses.includes(order.status)) return false;
    if (guard.paymentStatuses && !guard.paymentStatuses.includes(order.paymentStatus)) return false;
    if (guard.needsReview && !order.needsReview) return false;
    if (guard.withoutLabel && order.labelUrl) return false;
    if (change.status !== undefined) order.status = change.status;
    if (change.trackingCode !== undefined) order.trackingCode = change.trackingCode;
    if (change.canceledAt !== undefined) order.canceledAt = change.canceledAt.toISOString();
    if (change.needsReview !== undefined) order.needsReview = change.needsReview;
    if (change.reviewedAt !== undefined) order.reviewedAt = change.reviewedAt.toISOString();
    if (change.reviewedBy !== undefined) order.reviewedBy = change.reviewedBy;
    return true;
  }

  async claimLabel(id: number, now: Date, staleBefore: Date): Promise<boolean> {
    this.claims.push({ now, staleBefore });
    const order = this.byId(id);
    this.onClaim?.(order);
    if (order.status !== 'paid' && order.status !== 'processing') return false;
    if (order.labelUrl) return false;
    if (order.labelLockAt && order.labelLockAt.getTime() > staleBefore.getTime()) return false;
    order.labelLockAt = now;
    return true;
  }

  async saveLabelCart(id: number, cartId: string): Promise<void> {
    this.byId(id).cartId = cartId;
  }

  async saveLabelUrl(id: number, url: string): Promise<void> {
    this.byId(id).labelUrl = url;
  }

  async releaseLabel(id: number, lockedAt: Date): Promise<void> {
    const order = this.byId(id);
    if (order.labelLockAt?.getTime() === lockedAt.getTime()) order.labelLockAt = null;
  }
}

export interface FakeCart extends RemoteLabelState {
  id: string;
}

export class FakeLabelProvider implements LabelProvider {
  calls: Array<{ stage: LabelStage; cartId?: string; order?: LabelOrder }> = [];
  carts = new Map<string, FakeCart>();
  failures = new Map<LabelStage, number | null>();
  incompleteProducts = false;
  private counter = 0;

  failOn(stage: LabelStage, httpStatus: number | null = 503): void {
    this.failures.set(stage, httpStatus);
  }

  stages(): LabelStage[] {
    return this.calls.map((call) => call.stage);
  }

  private maybeFail(stage: LabelStage): void {
    if (this.failures.has(stage)) throw new LabelProviderError(stage, this.failures.get(stage) ?? null);
  }

  private cart(cartId: string): FakeCart {
    const cart = this.carts.get(cartId);
    if (!cart) throw new Error(`carrinho ${cartId} não existe no fake`);
    return cart;
  }

  async createCart(order: LabelOrder): Promise<string> {
    this.calls.push({ stage: 'createCart', order });
    if (this.incompleteProducts) throw new LabelProductsIncompleteError();
    this.maybeFail('createCart');
    this.counter += 1;
    const id = `cart-${this.counter}`;
    this.carts.set(id, { id, purchased: false, generated: false, canceled: false });
    return id;
  }

  async findCart(cartId: string): Promise<RemoteLabelState | null> {
    this.calls.push({ stage: 'findCart', cartId });
    this.maybeFail('findCart');
    const cart = this.carts.get(cartId);
    return cart ? { purchased: cart.purchased, generated: cart.generated, canceled: cart.canceled } : null;
  }

  async purchase(cartId: string): Promise<void> {
    this.calls.push({ stage: 'purchase', cartId });
    this.maybeFail('purchase');
    this.cart(cartId).purchased = true;
  }

  async generate(cartId: string): Promise<void> {
    this.calls.push({ stage: 'generate', cartId });
    this.maybeFail('generate');
    this.cart(cartId).generated = true;
  }

  async print(cartId: string): Promise<string> {
    this.calls.push({ stage: 'print', cartId });
    this.maybeFail('print');
    return `https://melhorenvio.test/etiquetas/${cartId}.pdf`;
  }
}

export class FakeClock implements Clock {
  constructor(public current = new Date('2026-12-28T12:00:00.000Z')) {}

  now(): Date {
    return new Date(this.current.getTime());
  }
}

export class FakeLogger implements Logger {
  infos: string[] = [];
  warnings: string[] = [];
  errors: Array<{ message: string; error?: unknown }> = [];

  info(message: string): void {
    this.infos.push(message);
  }

  warn(message: string): void {
    this.warnings.push(message);
  }

  error(message: string, error?: unknown): void {
    this.errors.push({ message, error });
  }

  allText(): string {
    return [
      ...this.infos,
      ...this.warnings,
      ...this.errors.map(({ message, error }) => `${message} ${error instanceof Error ? error.message : String(error ?? '')}`),
    ].join('\n');
  }
}
