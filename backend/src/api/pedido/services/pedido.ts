import { factories } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { normalizeCartItems, type CartItem } from '../../../utils/cart';
import {
  applyOrderStock,
  registerCouponUsage,
  releaseCouponUsage,
  StockShortageError,
} from '../utils/inventory';

const { ApplicationError } = errors;

const ORDER_UID = 'api::pedido.pedido';
const PAYABLE_STATUSES = ['unpaid', 'failed'];
const PAID_STATUSES = ['paid', 'partially_refunded'];
const RECIPIENT_REQUIRED_FIELDS = [
  'name',
  'cpf',
  'email',
  'phone',
  'zipcode',
  'street',
  'number',
  'neighborhood',
  'city',
  'state',
] as const;

let cachedStripeClient: any = null;

type StripeRefs = {
  orderId?: unknown;
  stripeCheckoutSessionId?: string | null;
  stripePaymentIntentId?: string | null;
  stripeCustomerId?: string | null;
  stripePaymentMethod?: string | null;
};

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toInteger(value: unknown): number | null {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return null;
  return parsed;
}

function normalizeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function normalizeEmail(value: unknown): string {
  return normalizeText(value).toLowerCase();
}

function normalizeCouponCode(value: unknown): string {
  return normalizeText(value).toUpperCase();
}

function onlyDigits(value: unknown): string {
  return normalizeText(value).replace(/\D/g, '');
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function createOrderNumberCandidate() {
  const now = new Date();
  const date =
    now.getFullYear().toString() +
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0');

  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `PED-${date}-${random}`;
}

async function generateUniqueOrderNumber(strapi: any): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const candidate = createOrderNumberCandidate();

    const existing = await strapi.db.query(ORDER_UID).findOne({
      where: { orderNumber: candidate },
      select: ['id'],
    });

    if (!existing) return candidate;
  }

  throw new ApplicationError('Nao foi possivel gerar numero de pedido unico.');
}

function toCents(value: unknown): number {
  return Math.round(toNumber(value) * 100);
}

function fromCents(value: number): number {
  return roundCurrency(value / 100);
}

function parsePositiveId(value: unknown): number | null {
  const parsed = toInteger(value);
  if (parsed === null || parsed <= 0) return null;
  return parsed;
}

function pickUnitPrice(product: Record<string, unknown>, variant: Record<string, unknown> | null) {
  const candidates = [variant?.salePrice, variant?.price, product.salePrice, product.price];

  for (const value of candidates) {
    const price = roundCurrency(toNumber(value));
    if (price > 0) {
      return price;
    }
  }

  return null;
}

function normalizeBaseUrl(value: unknown): string {
  const base = normalizeText(value);
  if (!base) return '';
  return base.replace(/\/+$/, '');
}

function ensureStripeSessionIdInSuccessUrl(value: string): string {
  if (value.includes('{CHECKOUT_SESSION_ID}')) return value;
  const separator = value.includes('?') ? '&' : '?';
  return `${value}${separator}session_id={CHECKOUT_SESSION_ID}`;
}

function inferPublicBaseUrlFromStripeUrls(): string {
  const stripeUrls = [process.env.STRIPE_SUCCESS_URL, process.env.STRIPE_CANCEL_URL];

  for (const candidate of stripeUrls) {
    const normalized = normalizeText(candidate);
    if (!normalized) continue;

    try {
      const parsed = new URL(normalized);
      return `${parsed.protocol}//${parsed.host}`;
    } catch {
      continue;
    }
  }

  return '';
}

function getPublicAssetBaseUrl(): string {
  const explicitBase = normalizeBaseUrl(process.env.STRAPI_PUBLIC_URL ?? process.env.PUBLIC_URL);
  if (explicitBase) return explicitBase;
  return inferPublicBaseUrlFromStripeUrls();
}

function extractFirstMediaPath(value: unknown): string {
  if (!value) return '';

  if (Array.isArray(value)) {
    for (const item of value) {
      const nested = extractFirstMediaPath(item);
      if (nested) return nested;
    }
    return '';
  }

  if (typeof value !== 'object') return '';

  return normalizeText((value as Record<string, unknown>).url);
}

function toPublicMediaUrl(path: string): string {
  const normalizedPath = normalizeText(path);
  if (!normalizedPath) return '';

  if (normalizedPath.startsWith('http://') || normalizedPath.startsWith('https://')) {
    return normalizedPath;
  }

  const base = getPublicAssetBaseUrl();
  if (!base) return '';

  try {
    return new URL(normalizedPath, `${base}/`).toString();
  } catch {
    return '';
  }
}

function getStripeClient() {
  const secretKey = String(process.env.STRIPE_SECRET_KEY ?? '').trim();
  if (!secretKey) {
    throw new Error('STRIPE_SECRET_KEY nao configurada.');
  }

  if (!cachedStripeClient) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Stripe = require('stripe');
    cachedStripeClient = new Stripe(secretKey);
  }

  return cachedStripeClient;
}

function normalizeRecipient(value: unknown, fallbackEmail: string): Record<string, string> {
  const source =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};

  const text = (field: string) => normalizeText(source[field]).slice(0, 120);

  const recipient: Record<string, string> = {
    name: text('name'),
    cpf: onlyDigits(source.cpf).slice(0, 11),
    email: normalizeEmail(source.email) || fallbackEmail,
    phone: onlyDigits(source.phone).slice(0, 13),
    zipcode: onlyDigits(source.zipcode).slice(0, 8),
    street: text('street'),
    number: text('number'),
    complement: text('complement'),
    neighborhood: text('neighborhood'),
    city: text('city'),
    state: text('state').toUpperCase().slice(0, 2),
  };

  const missing = RECIPIENT_REQUIRED_FIELDS.filter((field) => !recipient[field]);
  if (missing.length > 0) {
    throw new ApplicationError(
      'Preencha nome, CPF, telefone, e-mail e o endereco completo para a entrega.',
    );
  }

  return recipient;
}

function validateStockOrFail(stockValue: unknown, requestedQuantity: number, label: string) {
  if (stockValue === null || stockValue === undefined || stockValue === '') {
    return;
  }

  const stock = toInteger(stockValue);
  if (stock === null) return;

  if (requestedQuantity > stock) {
    throw new ApplicationError(`Estoque insuficiente para ${label}. Disponivel: ${stock}.`);
  }
}

function buildVariantDescription(variant: Record<string, unknown> | null): string {
  if (!variant) return '';

  return [variant.cor, variant.tamanho]
    .map((value) => normalizeText(value))
    .filter(Boolean)
    .join(' / ');
}

function distributeDiscountByLine(lineTotalsInCents: number[], discountInCents: number) {
  if (discountInCents <= 0 || lineTotalsInCents.length === 0) {
    return lineTotalsInCents.slice();
  }

  const totalInCents = lineTotalsInCents.reduce((acc, current) => acc + current, 0);
  if (totalInCents <= 0) {
    return lineTotalsInCents.slice();
  }

  let remainingDiscount = Math.min(discountInCents, totalInCents);
  let remainingBase = totalInCents;
  const discounted = lineTotalsInCents.slice();

  for (let i = 0; i < discounted.length; i++) {
    const lineTotal = discounted[i];
    if (lineTotal <= 0) continue;

    const lineDiscount =
      i === discounted.length - 1
        ? Math.min(remainingDiscount, lineTotal)
        : Math.min(Math.round((lineTotal / remainingBase) * remainingDiscount), lineTotal);

    discounted[i] = Math.max(lineTotal - lineDiscount, 0);
    remainingDiscount -= lineDiscount;
    remainingBase -= lineTotal;
  }

  if (remainingDiscount > 0) {
    const lastIndex = discounted.length - 1;
    discounted[lastIndex] = Math.max(discounted[lastIndex] - remainingDiscount, 0);
  }

  return discounted;
}

async function getOrCreateClienteByUserId(strapi: any, user: any) {
  const existing = await strapi.db.query('api::cliente.cliente').findOne({
    where: { user: { id: user.id } },
    select: ['id'],
  });

  if (existing) return existing;

  return strapi.db.query('api::cliente.cliente').create({
    data: {
      user: user.id,
      fullName: user.username ?? null,
      isActive: true,
    },
    select: ['id'],
  });
}

async function buildPricedOrderItems(strapi: any, cartItems: CartItem[]) {
  const pricedItems: Array<Record<string, unknown>> = [];
  const stripeImageUrls: Array<string | null> = [];

  for (const item of cartItems) {
    const product = await strapi.db.query('api::produto.produto').findOne({
      where: { id: item.productId },
      select: ['id', 'name', 'slug', 'price', 'salePrice', 'stock', 'publishedAt'],
      populate: { images: { select: ['url'] } },
    });

    if (!product) {
      throw new ApplicationError(`Produto ${item.productId} nao encontrado.`);
    }

    if (!product.publishedAt) {
      throw new ApplicationError(`Produto "${product.name}" nao esta publicado.`);
    }

    let variant: Record<string, unknown> | null = null;

    if (item.productVariantId) {
      variant = await strapi.db.query('api::produto-variante.produto-variante').findOne({
        where: {
          id: item.productVariantId,
          produto: { id: item.productId },
        },
        select: ['id', 'price', 'salePrice', 'stock', 'cor', 'tamanho', 'publishedAt'],
        populate: { images: { select: ['url'] } },
      });

      if (!variant) {
        throw new ApplicationError(
          `Variante ${item.productVariantId} nao encontrada para o produto ${item.productId}.`,
        );
      }

      if (!variant.publishedAt) {
        throw new ApplicationError(`Variante ${item.productVariantId} nao esta publicada.`);
      }
    }

    const unitPrice = pickUnitPrice(product, variant);
    if (unitPrice === null) {
      throw new ApplicationError(`Produto "${product.name}" sem preco valido para checkout.`);
    }

    const variantDescription = buildVariantDescription(variant);
    const productName = normalizeText(product.name) || `Produto ${product.id}`;

    validateStockOrFail(
      variant ? variant.stock : product.stock,
      item.quantity,
      variantDescription ? `${productName} (${variantDescription})` : productName,
    );

    const orderItem: Record<string, unknown> = {
      productId: product.id,
      quantity: item.quantity,
      unitPrice,
      lineTotal: roundCurrency(item.quantity * unitPrice),
      productName,
    };

    const productSlug = normalizeText(product.slug);
    if (productSlug) orderItem.productSlug = productSlug;
    if (variantDescription) orderItem.variantDescription = variantDescription;
    if (variant) orderItem.productVariantId = variant.id;

    const mediaPath =
      extractFirstMediaPath(variant?.images) || extractFirstMediaPath(product.images);
    stripeImageUrls.push(toPublicMediaUrl(mediaPath) || null);

    pricedItems.push(orderItem);
  }

  return { items: pricedItems, stripeImageUrls };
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
  async createCheckoutSessionForUser(payload: {
    user?: any | null;
    payload: Record<string, unknown>;
  }) {
    const user = payload.user ?? null;
    const input = payload.payload ?? {};

    const customerEmail = normalizeEmail(input.customerEmail ?? user?.email);
    if (!customerEmail) {
      throw new ApplicationError('Informe um email valido para continuar com o pagamento.');
    }

    const successUrl = normalizeText(process.env.STRIPE_SUCCESS_URL);
    const cancelUrl = normalizeText(process.env.STRIPE_CANCEL_URL);
    if (!successUrl || !cancelUrl) {
      throw new Error('Defina STRIPE_SUCCESS_URL e STRIPE_CANCEL_URL no ambiente.');
    }

    const stripe = getStripeClient();
    const cartItems = normalizeCartItems(input.items);
    const recipient = normalizeRecipient(input.recipient_address, customerEmail);
    const { items: orderItems, stripeImageUrls } = await buildPricedOrderItems(strapi, cartItems);

    const subtotal = roundCurrency(
      orderItems.reduce((acc, item) => acc + toNumber(item.lineTotal), 0),
    );

    let couponId: number | null = null;
    let couponCode = '';
    let discountTotal = 0;

    const requestedCouponCode = normalizeCouponCode(input.couponCode);
    if (requestedCouponCode) {
      const couponValidation = await (strapi.service('api::cupom.cupom') as any).validateForSubtotal(
        requestedCouponCode,
        subtotal,
        customerEmail,
        user?.id ?? null,
      );

      if (!couponValidation?.valid) {
        throw new ApplicationError(couponValidation?.message ?? 'Cupom invalido.');
      }

      couponId = parsePositiveId(couponValidation.couponId);
      couponCode = normalizeCouponCode(couponValidation.code ?? requestedCouponCode);
      discountTotal = roundCurrency(toNumber(couponValidation.discountAmount));
    }

    const shippingOption = await (strapi.service('api::shipping.shipping') as any).findOption({
      zipcode: recipient.zipcode,
      orderItems: cartItems,
      serviceId: parsePositiveId(input.shipping_service_id),
    });
    const shippingTotal = roundCurrency(toNumber(shippingOption.price));
    const total = roundCurrency(Math.max(subtotal - discountTotal + shippingTotal, 0));

    if (total <= 0) {
      throw new ApplicationError('Total do pedido deve ser maior que zero.');
    }

    const subtotalCents = orderItems.reduce((acc, item) => acc + toCents(item.lineTotal), 0);
    const discountCents = Math.min(toCents(discountTotal), subtotalCents);
    const shippingCents = toCents(shippingTotal);
    const discountedLineCents = distributeDiscountByLine(
      orderItems.map((item) => toCents(item.lineTotal)),
      discountCents,
    );

    const cliente = user?.id ? await getOrCreateClienteByUserId(strapi, user) : null;
    const clienteId = toInteger(cliente?.id);

    const pedidoData: Record<string, unknown> = {
      orderNumber: await generateUniqueOrderNumber(strapi),
      customerEmail,
      customerName: recipient.name,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      currency: 'BRL',
      items: orderItems,
      subtotal,
      discountTotal,
      shippingTotal,
      total,
      shipping_service: shippingOption.name,
      shipping_carrier: shippingOption.carrier,
      shipping_service_id: shippingOption.id,
      shipping_price: shippingTotal,
      shipping_deadline: shippingOption.deadline,
      recipient_address: recipient,
    };

    if (clienteId) pedidoData.cliente = clienteId;
    if (couponCode) pedidoData.couponCode = couponCode;
    if (couponId !== null) pedidoData.coupon = couponId;

    const pedido: any = await strapi.entityService.create(ORDER_UID as any, {
      data: pedidoData as any,
    });

    const orderId = parsePositiveId(pedido?.id);
    if (orderId === null) {
      throw new Error('Falha ao identificar pedido criado.');
    }

    const stripeLineItems = orderItems.map((item, index) => {
      const variantDescription = normalizeText(item.variantDescription);
      const quantity = toInteger(item.quantity) ?? 1;
      const lineNameBase = variantDescription
        ? `${item.productName} (${variantDescription})`
        : String(item.productName);
      const productData: Record<string, unknown> = {
        name: quantity > 1 ? `${lineNameBase} x${quantity}` : lineNameBase,
      };
      const stripeImageUrl = stripeImageUrls[index];
      if (stripeImageUrl) {
        productData.images = [stripeImageUrl];
      }

      return {
        quantity: 1,
        price_data: {
          currency: 'brl',
          product_data: productData,
          unit_amount: discountedLineCents[index],
        },
      };
    });

    if (shippingCents > 0) {
      stripeLineItems.push({
        quantity: 1,
        price_data: {
          currency: 'brl',
          product_data: { name: `Frete - ${shippingOption.carrier} ${shippingOption.name}` },
          unit_amount: shippingCents,
        },
      });
    }

    const stripeTotalCents = stripeLineItems.reduce(
      (acc, item) => acc + item.price_data.unit_amount * item.quantity,
      0,
    );
    if (stripeTotalCents !== toCents(total)) {
      throw new Error(
        `Total do Stripe divergente: esperado ${total.toFixed(2)}, calculado ${fromCents(stripeTotalCents).toFixed(2)}.`,
      );
    }

    const metadata = { orderId: String(orderId) };

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: customerEmail,
      client_reference_id: String(orderId),
      success_url: ensureStripeSessionIdInSuccessUrl(successUrl),
      cancel_url: cancelUrl,
      payment_method_types: ['card'],
      line_items: stripeLineItems,
      metadata,
      payment_intent_data: { metadata },
    });

    await strapi.db.query(ORDER_UID).update({
      where: { id: orderId },
      data: {
        stripeCheckoutSessionId: normalizeText(session.id) || undefined,
        stripePaymentIntentId:
          typeof session.payment_intent === 'string' ? session.payment_intent : undefined,
      },
    });

    return {
      data: {
        orderId,
        orderNumber: pedido.orderNumber,
        currency: 'BRL',
        subtotal,
        discountTotal,
        shippingTotal,
        total,
        couponCode: couponCode || null,
        stripeCheckoutSessionId: session.id,
        checkoutUrl: session.url,
      },
    };
  },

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
    setImmediate(() => {
      (strapi.service('api::shipping.shipping') as any)
        .createLabelForOrder(orderId)
        .catch((error: unknown) =>
          strapi.log.error(`[melhorenvio] falha ao gerar etiqueta do pedido ${orderId}`, error),
        );
    });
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
