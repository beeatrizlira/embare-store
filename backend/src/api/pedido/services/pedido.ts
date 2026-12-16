import { factories } from '@strapi/strapi';
import { StrapiLabelScheduler } from '../../../modules/checkout/infrastructure/strapi/label-scheduler';
import {
  applyOrderStock,
  registerCouponUsage,
  releaseCouponUsage,
  StockShortageError,
} from '../utils/inventory';

const ORDER_UID = 'api::pedido.pedido';
const PAYABLE_STATUSES = ['unpaid', 'failed'];
const PAID_STATUSES = ['paid', 'partially_refunded'];

type StripeRefs = {
  orderId?: unknown;
  stripeCheckoutSessionId?: string | null;
  stripePaymentIntentId?: string | null;
  stripeCustomerId?: string | null;
  stripePaymentMethod?: string | null;
};

function toInteger(value: unknown): number | null {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return null;
  return parsed;
}

function normalizeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function parsePositiveId(value: unknown): number | null {
  const parsed = toInteger(value);
  if (parsed === null || parsed <= 0) return null;
  return parsed;
}

async function findOrderByStripeReferences(strapi: any, refs: StripeRefs) {
  const orderId = parsePositiveId(refs.orderId);
  const orderDocumentId = orderId === null ? normalizeText(refs.orderId) : '';
  const sessionId = normalizeText(refs.stripeCheckoutSessionId);
  const paymentIntentId = normalizeText(refs.stripePaymentIntentId);

  const where =
    orderId !== null
      ? { id: orderId }
      : orderDocumentId
        ? { documentId: orderDocumentId }
        : paymentIntentId
          ? { stripePaymentIntentId: paymentIntentId }
          : sessionId
            ? { stripeCheckoutSessionId: sessionId }
            : null;

  if (!where) return null;

  return strapi.db.query(ORDER_UID).findOne({
    where,
    select: ['id', 'notes', 'stockApplied'],
    populate: { items: true, coupon: { select: ['id'] } },
  });
}

function stripeIdOf(value: unknown): string | null {
  if (typeof value === 'string') return value;
  return normalizeText((value as { id?: unknown } | null)?.id) || null;
}

function extractStripeRefs(type: string, object: any): StripeRefs {
  const isSession = type.startsWith('checkout.session.');
  const isPaymentIntent = type.startsWith('payment_intent.');

  return {
    orderId: object.metadata?.orderId ?? (isSession ? object.client_reference_id : undefined),
    stripeCheckoutSessionId: isSession ? stripeIdOf(object) : null,
    stripePaymentIntentId: isPaymentIntent ? stripeIdOf(object) : stripeIdOf(object.payment_intent),
    stripeCustomerId: stripeIdOf(object.customer),
    stripePaymentMethod: Array.isArray(object.payment_method_types)
      ? object.payment_method_types[0] ?? null
      : null,
  };
}

function appendNote(current: unknown, note: string): string {
  const existing = normalizeText(current);
  const line = `[${new Date().toISOString()}] ${note}`;
  return existing ? `${existing}\n${line}` : line;
}

function stripeData(refs: StripeRefs) {
  return {
    stripeCheckoutSessionId: normalizeText(refs.stripeCheckoutSessionId) || undefined,
    stripePaymentIntentId: normalizeText(refs.stripePaymentIntentId) || undefined,
    stripeCustomerId: normalizeText(refs.stripeCustomerId) || undefined,
    stripePaymentMethod: normalizeText(refs.stripePaymentMethod) || undefined,
  };
}

export default factories.createCoreService(ORDER_UID as any, ({ strapi }) => ({
  async confirmPaymentFromStripe(refs: StripeRefs) {
    const order = await findOrderByStripeReferences(strapi, refs);
    if (!order) {
      return { updated: false, message: 'Pedido nao identificado.' };
    }

    const couponId = parsePositiveId(order.coupon?.id);
    const paidData = {
      status: 'paid',
      paymentStatus: 'paid',
      paidAt: new Date(),
      ...stripeData(refs),
    };

    const claimPayment = async (data: Record<string, unknown>) => {
      const { count } = await strapi.db.query(ORDER_UID).updateMany({
        where: { id: order.id, paymentStatus: { $in: PAYABLE_STATUSES } },
        data,
      });
      return count > 0;
    };

    const reviewNotes: string[] = [];
    let claimed = false;

    try {
      claimed = await strapi.db.transaction(async ({ trx }) => {
        if (!(await claimPayment({ ...paidData, stockApplied: true }))) return false;
        await applyOrderStock(strapi, trx, order.items ?? [], 'decrease');
        if (couponId && !(await registerCouponUsage(strapi, trx, couponId))) {
          reviewNotes.push('Cupom usado acima do limite configurado.');
        }
        return true;
      });
    } catch (error) {
      if (!(error instanceof StockShortageError)) throw error;

      reviewNotes.push(
        `Pagamento confirmado sem estoque suficiente (${error.message}). Verifique a reposicao ou reembolse a cliente.`,
      );
      claimed = await strapi.db.transaction(async ({ trx }) => {
        if (!(await claimPayment({ ...paidData, stockApplied: false }))) return false;
        if (couponId) await registerCouponUsage(strapi, trx, couponId);
        return true;
      });
    }

    if (!claimed) {
      return { updated: false, orderId: order.id, message: 'Pagamento ja registrado.' };
    }

    if (reviewNotes.length > 0) {
      await strapi.db.query(ORDER_UID).update({
        where: { id: order.id },
        data: { needsReview: true, notes: appendNote(order.notes, reviewNotes.join(' ')) },
      });
      strapi.log.warn(`[pedido ${order.id}] precisa de revisao: ${reviewNotes.join(' ')}`);
    }

    return { updated: true, orderId: order.id, needsReview: reviewNotes.length > 0 };
  },

  async markPaymentFailedFromStripe(refs: StripeRefs) {
    const order = await findOrderByStripeReferences(strapi, refs);
    if (!order) {
      return { updated: false, message: 'Pedido nao identificado.' };
    }

    const { count } = await strapi.db.query(ORDER_UID).updateMany({
      where: { id: order.id, paymentStatus: 'unpaid' },
      data: { status: 'payment_failed', paymentStatus: 'failed', ...stripeData(refs) },
    });

    return { updated: count > 0 };
  },

  async markExpiredFromStripe(refs: StripeRefs) {
    const order = await findOrderByStripeReferences(strapi, refs);
    if (!order) {
      return { updated: false, message: 'Pedido nao identificado.' };
    }

    const { count } = await strapi.db.query(ORDER_UID).updateMany({
      where: { id: order.id, paymentStatus: { $in: PAYABLE_STATUSES } },
      data: { status: 'canceled', canceledAt: new Date() },
    });

    return { updated: count > 0 };
  },

  async markRefundedFromStripe(refs: StripeRefs, fullRefund: boolean) {
    const order = await findOrderByStripeReferences(strapi, refs);
    if (!order) {
      return { updated: false, message: 'Pedido nao identificado.' };
    }

    if (!fullRefund) {
      const { count } = await strapi.db.query(ORDER_UID).updateMany({
        where: { id: order.id, paymentStatus: 'paid' },
        data: { paymentStatus: 'partially_refunded' },
      });
      return { updated: count > 0 };
    }

    const couponId = parsePositiveId(order.coupon?.id);

    const updated = await strapi.db.transaction(async ({ trx }) => {
      const { count } = await strapi.db.query(ORDER_UID).updateMany({
        where: { id: order.id, paymentStatus: { $in: PAID_STATUSES } },
        data: { status: 'refunded', paymentStatus: 'refunded', stockApplied: false },
      });
      if (!count) return false;

      if (order.stockApplied) {
        await applyOrderStock(strapi, trx, order.items ?? [], 'increase');
      }
      if (couponId) await releaseCouponUsage(strapi, trx, couponId);
      return true;
    });

    return { updated };
  },

  scheduleShippingLabel(orderId: number) {
    new StrapiLabelScheduler(strapi).schedule(orderId);
  },

  async processStripeEvent(event: any) {
    const type = String(event?.type ?? '');
    const object = event?.data?.object ?? {};
    const refs = extractStripeRefs(type, object);

    switch (type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        if (object.payment_status !== 'paid') {
          return { handled: true, updated: false, message: 'Pagamento ainda pendente.' };
        }

        const result = await this.confirmPaymentFromStripe(refs);
        if (result.updated && !result.needsReview && result.orderId) {
          this.scheduleShippingLabel(result.orderId);
        }
        return { handled: true, ...result };
      }

      case 'checkout.session.async_payment_failed':
      case 'payment_intent.payment_failed':
        return { handled: true, ...(await this.markPaymentFailedFromStripe(refs)) };

      case 'checkout.session.expired':
        return { handled: true, ...(await this.markExpiredFromStripe(refs)) };

      case 'charge.refunded':
        return {
          handled: true,
          ...(await this.markRefundedFromStripe(refs, Boolean(object.refunded))),
        };

      default:
        return { handled: false, updated: false, message: 'Evento ignorado.' };
    }
  },
}));
