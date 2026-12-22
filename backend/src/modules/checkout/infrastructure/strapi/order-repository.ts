import { randomBytes } from 'node:crypto';
import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { Money } from '../../domain/money';
import type { PaymentMethod } from '../../domain/payment-method';
import { transitionFor, type PaymentEventType } from '../../domain/payment-transitions';
import type {
  CreatedOrder,
  OrderDraft,
  OrderRepository,
  OrderSnapshot,
  PaymentRefs,
  Tx,
} from '../../application/ports';

const ORDER_UID = 'api::pedido.pedido';
const CLIENTE_UID = 'api::cliente.cliente';
const USER_UID = 'plugin::users-permissions.user';

type Row = Record<string, any>;

function createOrderNumberCandidate(): string {
  const now = new Date();
  const date =
    now.getFullYear().toString() +
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0');
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `PED-${date}-${random}`;
}

export async function generateUniqueOrderNumber(strapi: Core.Strapi): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = createOrderNumberCandidate();
    const existing = await strapi.db
      .query(ORDER_UID as any)
      .findOne({ where: { orderNumber: candidate }, select: ['id'] });
    if (!existing) return candidate;
  }
  throw new errors.ApplicationError('Nao foi possivel gerar numero de pedido unico.');
}

export async function getOrCreateClienteByUserId(
  strapi: Core.Strapi,
  user: { id: number; username?: string | null },
): Promise<{ id: number }> {
  const existing = await strapi.db
    .query(CLIENTE_UID as any)
    .findOne({ where: { user: { id: user.id } }, select: ['id'] });
  if (existing) return existing as { id: number };

  return strapi.db.query(CLIENTE_UID as any).create({
    data: { user: user.id, fullName: user.username ?? null, isActive: true },
    select: ['id'],
  }) as Promise<{ id: number }>;
}

function refsData(refs: PaymentRefs): Row {
  const data: Row = {};
  if (refs.sessionId) data.stripeCheckoutSessionId = refs.sessionId;
  if (refs.paymentIntentId) data.stripePaymentIntentId = refs.paymentIntentId;
  if (refs.customerId) data.stripeCustomerId = refs.customerId;
  if (refs.paymentMethod) data.stripePaymentMethod = refs.paymentMethod;
  return data;
}

function toSnapshot(row: Row): OrderSnapshot {
  const items: Row[] = Array.isArray(row.items) ? row.items : [];
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    status: row.status,
    paymentStatus: row.paymentStatus,
    paymentMethod: (row.paymentMethod ?? null) as PaymentMethod | null,
    total: Money.fromReais(Number(row.total)),
    stockApplied: Boolean(row.stockApplied),
    couponId: row.coupon?.id ?? null,
    paymentCheckoutId: row.paymentCheckoutId ?? null,
    items: items.map((item) => ({
      productId: Number(item.productId),
      productVariantId: item.productVariantId ? Number(item.productVariantId) : null,
      quantity: Number(item.quantity),
      ...(item.productName ? { productName: String(item.productName) } : {}),
      ...(item.variantDescription ? { variantDescription: String(item.variantDescription) } : {}),
    })),
  };
}

export class StrapiOrderRepository implements OrderRepository {
  constructor(private readonly strapi: Core.Strapi) {}

  private get orders() {
    return this.strapi.db.query(ORDER_UID as any);
  }

  async create(draft: OrderDraft): Promise<CreatedOrder> {
    const { totals, shipping, coupon, recipient } = draft;
    const publicToken = randomBytes(16).toString('base64url');
    const data: Row = {
      orderNumber: await generateUniqueOrderNumber(this.strapi),
      publicToken,
      customerEmail: draft.customerEmail,
      customerName: recipient.name,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentMethod: draft.paymentMethod,
      currency: 'BRL',
      items: draft.lines.map((line) => ({
        productId: line.productId,
        quantity: line.quantity,
        unitPrice: line.unitPrice.toReais(),
        lineTotal: line.lineTotal.toReais(),
        productName: line.name,
        ...(line.slug ? { productSlug: line.slug } : {}),
        ...(line.variantDescription ? { variantDescription: line.variantDescription } : {}),
        ...(line.variantId ? { productVariantId: line.variantId } : {}),
      })),
      subtotal: totals.subtotal.toReais(),
      discountTotal: totals.couponDiscount.toReais(),
      pixDiscount: totals.pixDiscount.toReais(),
      shippingTotal: totals.shipping.toReais(),
      total: totals.total.toReais(),
      shipping_service: shipping.name,
      shipping_carrier: shipping.carrier,
      shipping_service_id: shipping.serviceId,
      shipping_price: shipping.price.toReais(),
      shipping_deadline: shipping.deadline,
      recipient_address: recipient,
    };

    if (draft.userId) data.cliente = (await this.clienteFor(draft.userId)).id;
    if (coupon) {
      data.couponCode = coupon.code;
      data.coupon = coupon.couponId;
    }

    const created = (await this.strapi.entityService.create(ORDER_UID as any, { data } as any)) as Row;
    return { id: created.id, orderNumber: created.orderNumber, publicToken };
  }

  async attachSession(id: number, sessionId: string, paymentIntentId: string | null): Promise<void> {
    await this.orders.update({
      where: { id },
      data: { stripeCheckoutSessionId: sessionId, ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}) },
    });
  }

  async attachCheckout(id: number, checkoutId: string): Promise<void> {
    await this.orders.update({ where: { id }, data: { paymentCheckoutId: checkoutId } });
  }

  async cancel(id: number): Promise<void> {
    await this.orders.update({ where: { id }, data: { status: 'canceled', canceledAt: new Date() } });
  }

  async findByPaymentRefs(refs: PaymentRefs): Promise<OrderSnapshot | null> {
    const where = refs.orderId
      ? { id: refs.orderId }
      : refs.paymentIntentId
        ? { stripePaymentIntentId: refs.paymentIntentId }
        : refs.sessionId
          ? { stripeCheckoutSessionId: refs.sessionId }
          : null;
    return where ? this.findOne(where) : null;
  }

  async findBySessionId(sessionId: string): Promise<OrderSnapshot | null> {
    return this.findOne({ stripeCheckoutSessionId: sessionId });
  }

  async findByCheckout(ref: { checkoutId: string | null; orderId: number | null }): Promise<OrderSnapshot | null> {
    const byCheckout = ref.checkoutId ? await this.findOne({ paymentCheckoutId: ref.checkoutId }) : null;
    if (byCheckout) return byCheckout;
    return ref.orderId ? this.findOne({ id: ref.orderId }) : null;
  }

  async findByPublicToken(token: string): Promise<OrderSnapshot | null> {
    return token ? this.findOne({ publicToken: token }) : null;
  }

  async applyTransition(
    id: number,
    event: PaymentEventType,
    refs: PaymentRefs,
    _tx?: Tx,
    extra?: { stockApplied?: boolean },
  ): Promise<boolean> {
    const transition = transitionFor(event);
    if (!transition) return false;

    const data: Row = { ...transition.to, ...refsData(refs) };
    if (extra?.stockApplied !== undefined) data.stockApplied = extra.stockApplied;
    if (transition.to.status === 'paid') data.paidAt = new Date();
    if (transition.to.status === 'canceled') data.canceledAt = new Date();

    const { count } = await this.orders.updateMany({
      where: { id, paymentStatus: { $in: transition.from } },
      data,
    });
    return count > 0;
  }

  async flagForReview(id: number, note: string): Promise<void> {
    const current = (await this.orders.findOne({ where: { id }, select: ['notes'] })) as Row | null;
    const existing = typeof current?.notes === 'string' ? current.notes.trim() : '';
    const line = `[${new Date().toISOString()}] ${note}`;
    await this.orders.update({
      where: { id },
      data: { needsReview: true, notes: existing ? `${existing}\n${line}` : line },
    });
  }

  private async findOne(where: Row): Promise<OrderSnapshot | null> {
    const row = (await this.orders.findOne({
      where,
      populate: { items: true, coupon: { select: ['id'] } },
    })) as Row | null;
    return row ? toSnapshot(row) : null;
  }

  private async clienteFor(userId: number): Promise<{ id: number }> {
    const user = (await this.strapi.db
      .query(USER_UID as any)
      .findOne({ where: { id: userId }, select: ['id', 'username'] })) as Row | null;
    return getOrCreateClienteByUserId(this.strapi, { id: userId, username: user?.username ?? null });
  }
}
