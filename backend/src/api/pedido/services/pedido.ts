/**
 * pedido service
 */

import { factories } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { addToCart, generateLabel } from '../../services/melhorEnvio';

const { ApplicationError } = errors;

let cachedStripeClient: any = null;

function isPaidStatus(status: unknown): boolean {
  return ['paid', 'partially_refunded', 'refunded'].includes(String(status));
}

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

    const existing = await strapi.db.query('api::pedido.pedido').findOne({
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

function toErrorMessage(error: unknown): string {
  if (typeof error === 'string' && error.trim()) return error.trim();

  const source = error as
    | {
        message?: unknown;
        raw?: { message?: unknown };
      }
    | null;

  const rawMessage =
    source?.raw?.message ??
    source?.message;

  if (typeof rawMessage === 'string' && rawMessage.trim()) {
    return rawMessage.trim();
  }

  return 'Erro desconhecido.';
}

function throwCheckoutStepError(step: string, error: unknown): never {
  throw new ApplicationError(`[${step}] ${toErrorMessage(error)}`);
}

type IdDebugEntry = {
  path: string;
  type: string;
  value: string;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isIdLikeKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return normalized === 'id' || normalized.endsWith('id') || normalized.endsWith('_id');
}

function formatDebugValue(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `[array:${value.length}]`;
  if (isPlainObject(value)) {
    try {
      return JSON.stringify(value).slice(0, 180);
    } catch {
      return '[object]';
    }
  }
  return String(value);
}

function collectIdDebugEntries(
  value: unknown,
  path = 'data',
  entries: IdDebugEntry[] = [],
): IdDebugEntry[] {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      collectIdDebugEntries(item, `${path}[${index}]`, entries);
    });
    return entries;
  }

  if (!isPlainObject(value)) {
    return entries;
  }

  for (const [key, fieldValue] of Object.entries(value)) {
    const nextPath = `${path}.${key}`;
    const fieldType = Array.isArray(fieldValue)
      ? 'array'
      : fieldValue === null
        ? 'null'
        : typeof fieldValue;

    if (isIdLikeKey(key)) {
      entries.push({
        path: nextPath,
        type: fieldType,
        value: formatDebugValue(fieldValue),
      });
    }

    // Campos JSON livres nao participam de resolucao de IDs internos do Strapi.
    if (key === 'shippingAddress' || key === 'billingAddress' || key === 'metadata') {
      continue;
    }

    if (Array.isArray(fieldValue) || isPlainObject(fieldValue)) {
      collectIdDebugEntries(fieldValue, nextPath, entries);
    }
  }

  return entries;
}

function formatIdDebugEntries(entries: IdDebugEntry[]): string {
  if (entries.length === 0) return 'sem-campos-id';

  return entries
    .slice(0, 40)
    .map((entry) => `${entry.path}(${entry.type})=${entry.value}`)
    .join(' | ');
}

function parseOrderId(value: unknown): number | null {
  const parsed = toInteger(value);
  if (parsed === null || parsed <= 0) return null;
  return parsed;
}

function pickUnitPrice(product: Record<string, unknown>, variant: Record<string, unknown> | null) {
  const candidates = [
    variant?.salePrice,
    variant?.price,
    product.salePrice,
    product.price,
  ];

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
  const normalized = normalizeText(value);
  if (!normalized) return '';

  const placeholder = '{CHECKOUT_SESSION_ID}';

  try {
    const parsed = new URL(normalized);
    const hasSessionParam =
      parsed.searchParams.has('session_id') ||
      parsed.searchParams.has('checkout_session_id') ||
      parsed.searchParams.has('stripe_checkout_session_id');

    if (!hasSessionParam) {
      parsed.searchParams.set('session_id', placeholder);
    }

    return parsed.toString();
  } catch {
    if (
      normalized.includes('session_id=') ||
      normalized.includes('checkout_session_id=') ||
      normalized.includes('stripe_checkout_session_id=')
    ) {
      return normalized;
    }

    const separator = normalized.includes('?') ? '&' : '?';
    return `${normalized}${separator}session_id=${encodeURIComponent(placeholder)}`;
  }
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
      // ignora URL inválida e tenta próximo fallback
    }
  }

  return '';
}

function getPublicAssetBaseUrl(): string {
  const explicitBase = normalizeBaseUrl(
    process.env.STRAPI_PUBLIC_URL ?? process.env.PUBLIC_URL,
  );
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

  const source = value as Record<string, unknown>;
  const directUrl = normalizeText(source.url);
  if (directUrl) return directUrl;

  const attributes = source.attributes as Record<string, unknown> | undefined;
  const attributesUrl = normalizeText(attributes?.url);
  if (attributesUrl) return attributesUrl;

  const dataField = source.data;
  if (dataField !== undefined) {
    return extractFirstMediaPath(dataField);
  }

  return '';
}

function toPublicMediaUrl(path: string): string {
  const normalizedPath = normalizeText(path);
  if (!normalizedPath) return '';

  if (
    normalizedPath.startsWith('http://') ||
    normalizedPath.startsWith('https://')
  ) {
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
    throw new ApplicationError('STRIPE_SECRET_KEY nao configurada.');
  }

  if (cachedStripeClient) {
    return cachedStripeClient;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Stripe = require('stripe');
    cachedStripeClient = new Stripe(secretKey);
    return cachedStripeClient;
  } catch (_error) {
    throw new ApplicationError(
      'Dependencia "stripe" nao instalada. Execute: npm install stripe',
    );
  }
}

function normalizeCartItems(rawItems: unknown) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new ApplicationError('Envie ao menos 1 item no carrinho.');
  }

  const merged = new Map<string, { productId: number; productVariantId: number | null; quantity: number }>();

  for (const rawItem of rawItems) {
    const item = (rawItem ?? {}) as Record<string, unknown>;
    const productId = toInteger(item.productId);
    const productVariantId = toInteger(item.productVariantId);
    const quantity = toInteger(item.quantity);

    if (!productId || productId < 1) {
      throw new ApplicationError('Cada item precisa de productId valido.');
    }

    if (!quantity || quantity < 1) {
      throw new ApplicationError(
        `Quantidade invalida para productId ${productId}.`,
      );
    }

    const key = `${productId}:${productVariantId ?? 0}`;
    const current = merged.get(key);

    if (current) {
      current.quantity += quantity;
      continue;
    }

    merged.set(key, { productId, productVariantId: productVariantId ?? null, quantity });
  }

  return Array.from(merged.values());
}

function buildVariantDescription(variant: Record<string, unknown> | null): string {
  if (!variant) return '';

  const parts = [variant.cor, variant.tamanho]
    .map((value) => normalizeText(value))
    .filter(Boolean);

  return parts.join(' / ');
}

function validateStockOrFail(stockValue: unknown, requestedQuantity: number, label: string) {
  if (stockValue === null || stockValue === undefined || stockValue === '') {
    return;
  }

  const stock = toInteger(stockValue);
  if (stock === null) return;

  if (requestedQuantity > stock) {
    throw new ApplicationError(
      `Estoque insuficiente para ${label}. Disponivel: ${stock}.`,
    );
  }
}

type StockMovementDirection = 'decrease' | 'increase';

function hasManagedStock(stockValue: unknown): boolean {
  return !(stockValue === null || stockValue === undefined || stockValue === '');
}

function buildStockLabel(parts: unknown[], fallback: string): string {
  const label = parts
    .map((part) => normalizeText(part))
    .filter(Boolean)
    .join(' / ');

  return label || fallback;
}

async function syncStockAcrossDocumentVersions(
  strapi: any,
  uid: 'api::produto.produto' | 'api::produto-variante.produto-variante',
  entity: Record<string, unknown>,
  nextStock: number,
) {
  const entityId = toInteger(entity.id);
  const documentId = normalizeText(entity.documentId);

  if (!documentId) {
    if (entityId !== null) {
      await strapi.db.query(uid).update({
        where: { id: entityId },
        data: { stock: nextStock },
      });
    }
    return;
  }

  const versions = (await strapi.db.query(uid).findMany({
    where: { documentId },
    select: ['id'],
  })) as Array<Record<string, unknown>> | null;

  if (!Array.isArray(versions) || versions.length === 0) {
    if (entityId !== null) {
      await strapi.db.query(uid).update({
        where: { id: entityId },
        data: { stock: nextStock },
      });
    }
    return;
  }

  for (const version of versions) {
    const versionId = toInteger(version.id);
    if (versionId === null) continue;

    await strapi.db.query(uid).update({
      where: { id: versionId },
      data: { stock: nextStock },
    });
  }
}

async function applyStockMovementForOrder(
  strapi: any,
  orderId: number,
  direction: StockMovementDirection,
) {
  const order = (await strapi.db.query('api::pedido.pedido').findOne({
    where: { id: orderId },
    select: ['id'],
    populate: { items: true },
  })) as { id: number; items?: Array<Record<string, unknown>> } | null;

  if (!order?.id || !Array.isArray(order.items) || order.items.length === 0) {
    return;
  }

  const directionFactor = direction === 'decrease' ? -1 : 1;

  for (const item of order.items) {
    const quantity = toInteger(item.quantity);
    if (!quantity || quantity < 1) continue;

    const variantId = toInteger(item.productVariantId);
    const productId = toInteger(item.productId);
    const itemName = normalizeText(item.productName);

    if (variantId) {
      const variant = (await strapi.db
        .query('api::produto-variante.produto-variante')
        .findOne({
          where: { id: variantId },
          select: ['id', 'documentId', 'stock', 'cor', 'tamanho'],
          populate: { produto: { select: ['name'] } },
        })) as Record<string, unknown> | null;

      if (!variant) {
        throw new ApplicationError(
          `Variante ${variantId} do pedido ${orderId} nao encontrada para ajuste de estoque.`,
        );
      }

      if (hasManagedStock(variant.stock)) {
        const currentStock = toInteger(variant.stock);
        const variantEntityId = toInteger(variant.id);

        if (currentStock !== null && variantEntityId !== null) {
          const nextStock = currentStock + directionFactor * quantity;
          const productFromVariant = variant.produto as
            | Record<string, unknown>
            | undefined;
          const label = buildStockLabel(
            [
              productFromVariant?.name,
              variant.cor,
              variant.tamanho,
              item.variantDescription,
              itemName,
            ],
            `variante ${variantId}`,
          );

          if (nextStock < 0) {
            throw new ApplicationError(
              `Estoque insuficiente para ${label}. Disponivel: ${currentStock}.`,
            );
          }

          await syncStockAcrossDocumentVersions(
            strapi,
            'api::produto-variante.produto-variante',
            variant,
            nextStock,
          );
        }
      }

      continue;
    }

    if (!productId) continue;

    const product = (await strapi.db.query('api::produto.produto').findOne({
      where: { id: productId },
      select: ['id', 'documentId', 'name', 'stock'],
    })) as Record<string, unknown> | null;

    if (!product) {
      throw new ApplicationError(
        `Produto ${productId} do pedido ${orderId} nao encontrado para ajuste de estoque.`,
      );
    }

    if (!hasManagedStock(product.stock)) continue;

    const currentStock = toInteger(product.stock);
    const productEntityId = toInteger(product.id);

    if (currentStock === null || productEntityId === null) continue;

    const nextStock = currentStock + directionFactor * quantity;
    const label = buildStockLabel([product.name, itemName], `produto ${productId}`);

    if (nextStock < 0) {
      throw new ApplicationError(
        `Estoque insuficiente para ${label}. Disponivel: ${currentStock}.`,
      );
    }

    await syncStockAcrossDocumentVersions(
      strapi,
      'api::produto.produto',
      product,
      nextStock,
    );
  }
}

function distributeDiscountByLine(
  lineTotalsInCents: number[],
  discountInCents: number,
) {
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

    let lineDiscount = 0;

    if (i === discounted.length - 1) {
      lineDiscount = Math.min(remainingDiscount, lineTotal);
    } else {
      lineDiscount = Math.min(
        Math.round((lineTotal / remainingBase) * remainingDiscount),
        lineTotal,
      );
    }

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

async function buildPricedOrderItems(
  strapi: any,
  cartItems: Array<{ productId: number; productVariantId: number | null; quantity: number }>,
) {
  const pricedItems: Array<Record<string, unknown>> = [];
  const stripeImageUrls: Array<string | null> = [];

  for (const item of cartItems) {
    const product = await strapi.db.query('api::produto.produto').findOne({
      where: { id: item.productId },
      select: ['id', 'name', 'slug', 'price', 'salePrice', 'stock', 'publishedAt'],
      populate: {
        images: {
          select: ['url'],
        },
      },
    });

    if (!product) {
      throw new ApplicationError(`Produto ${item.productId} nao encontrado.`);
    }

    if (!product.publishedAt) {
      throw new ApplicationError(`Produto "${product.name}" nao esta publicado.`);
    }

    const productEntityId = toInteger(product.id);
    if (!productEntityId) {
      throw new ApplicationError(
        `ID invalido retornado para o produto ${item.productId}.`,
      );
    }

    let variant: Record<string, unknown> | null = null;
    let variantEntityId: number | null = null;

    if (item.productVariantId) {
      variant = await strapi.db.query('api::produto-variante.produto-variante').findOne({
        where: {
          id: item.productVariantId,
          produto: { id: item.productId },
        },
        select: ['id', 'price', 'salePrice', 'stock', 'cor', 'tamanho', 'publishedAt'],
        populate: {
          images: {
            select: ['url'],
          },
        },
      });

      if (!variant) {
        throw new ApplicationError(
          `Variante ${item.productVariantId} nao encontrada para o produto ${item.productId}.`,
        );
      }

      if (!variant.publishedAt) {
        throw new ApplicationError(
          `Variante ${item.productVariantId} nao esta publicada.`,
        );
      }

      variantEntityId = toInteger(variant.id);
      if (!variantEntityId) {
        throw new ApplicationError(
          `ID invalido retornado para a variante ${item.productVariantId}.`,
        );
      }
    }

    const unitPrice = pickUnitPrice(product, variant);
    if (unitPrice === null) {
      throw new ApplicationError(
        `Produto "${product.name}" sem preco valido para checkout.`,
      );
    }

    if (variant) {
      validateStockOrFail(
        variant.stock,
        item.quantity,
        `${product.name} (variante ${variantEntityId})`,
      );
    } else {
      validateStockOrFail(product.stock, item.quantity, String(product.name));
    }

    const lineTotal = roundCurrency(item.quantity * unitPrice);
    const variantDescription = buildVariantDescription(variant);

    const productName = normalizeText(product.name) || `Produto ${productEntityId}`;

    const orderItem: Record<string, unknown> = {
      productId: productEntityId,
      quantity: item.quantity,
      unitPrice,
      lineTotal,
      productName,
    };

    const productSlug = normalizeText(product.slug);
    if (productSlug) orderItem.productSlug = productSlug;
    if (variantDescription) orderItem.variantDescription = variantDescription;
    if (variantEntityId) orderItem.productVariantId = variantEntityId;

    const mediaPath =
      extractFirstMediaPath((variant as Record<string, unknown> | null)?.images) ||
      extractFirstMediaPath(product.images);
    const publicMediaUrl = toPublicMediaUrl(mediaPath);
    stripeImageUrls.push(publicMediaUrl || null);

    pricedItems.push(orderItem);
  }

  return {
    items: pricedItems,
    stripeImageUrls,
  };
}

async function findOrderByStripeReferences(
  strapi: any,
  payload: {
    orderId?: number | string;
    stripeCheckoutSessionId?: string | null;
    stripePaymentIntentId?: string | null;
  },
) {
  const orderIdRaw = payload.orderId;
  const orderId = parseOrderId(orderIdRaw);
  const orderDocumentId =
    orderId === null ? normalizeText(orderIdRaw) : '';
  const sessionId = normalizeText(payload.stripeCheckoutSessionId);
  const paymentIntentId = normalizeText(payload.stripePaymentIntentId);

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

  if (!where) {
    return null;
  }

  return strapi.db.query('api::pedido.pedido').findOne({
    where,
    select: ['id', 'status', 'paymentStatus'],
    populate: { coupon: { select: ['id'] } },
  });
}

export default factories.createCoreService(
  'api::pedido.pedido' as any,
  ({ strapi }) => ({
    async createCheckoutSessionForUser(payload: {
      user?: any | null;
      payload: Record<string, unknown>;
    }) {
      const user = payload.user ?? null;
      const input = payload.payload ?? {};

      const customerEmail = normalizeEmail(input.customerEmail ?? user?.email);
      if (!customerEmail) {
        throw new ApplicationError(
          'Informe um email valido para continuar com o pagamento.',
        );
      }

      const currency = normalizeText(input.currency ?? 'BRL').toUpperCase() || 'BRL';
      if (currency !== 'BRL') {
        throw new ApplicationError('No momento, apenas BRL esta habilitado no checkout.');
      }

      const successUrl = normalizeText(process.env.STRIPE_SUCCESS_URL);
      const cancelUrl = normalizeText(process.env.STRIPE_CANCEL_URL);
      if (!successUrl || !cancelUrl) {
        throw new ApplicationError(
          'Defina STRIPE_SUCCESS_URL e STRIPE_CANCEL_URL no ambiente.',
        );
      }
      const successUrlWithSessionId = ensureStripeSessionIdInSuccessUrl(successUrl);

      const stripe = getStripeClient();

      let cartItems: Array<{
        productId: number;
        productVariantId: number | null;
        quantity: number;
      }>;

      try {
        cartItems = normalizeCartItems(input.items);
      } catch (error) {
        throwCheckoutStepError('checkout:items', error);
      }

      let orderItems: Array<Record<string, unknown>>;
      let stripeImageUrls: Array<string | null>;

      try {
        const pricedOrder = await buildPricedOrderItems(strapi, cartItems);
        orderItems = pricedOrder.items;
        stripeImageUrls = pricedOrder.stripeImageUrls;
      } catch (error) {
        throwCheckoutStepError('checkout:price-items', error);
      }

      const subtotal = roundCurrency(
        orderItems.reduce((acc, item) => acc + toNumber(item.lineTotal), 0),
      );

      let couponId: number | null = null;
      let couponCode = '';
      let discountTotal = 0;

      const requestedCouponCode = normalizeCouponCode(input.couponCode);
      if (requestedCouponCode) {
        const cupomService = strapi.service('api::cupom.cupom') as any;
        const couponValidation = await cupomService.validateForSubtotal(
          requestedCouponCode,
          subtotal,
          customerEmail,
          user?.id ?? null,
        );

        if (!couponValidation?.valid) {
          throw new ApplicationError(
            couponValidation?.message ?? 'Cupom invalido.',
          );
        }

        const parsedCouponId = parseOrderId(couponValidation.couponId);
        couponId = parsedCouponId;
        couponCode = normalizeCouponCode(couponValidation.code ?? requestedCouponCode);
        discountTotal = roundCurrency(toNumber(couponValidation.discountAmount));
      }

      // Campos de frete do Melhor Envio enviados pelo frontend
      const shippingService = normalizeText(input.shipping_service);
      const shippingCarrier = normalizeText(input.shipping_carrier);
      const shippingServiceId = toInteger(input.shipping_service_id);
      const shippingPrice = roundCurrency(Math.max(toNumber(input.shipping_price ?? 0), 0));
      const shippingDeadline = toInteger(input.shipping_deadline);
      const recipientAddress = (input.recipient_address ?? null) as Record<string, unknown> | null;

      // Prefere shipping_price (Melhor Envio); mantém shippingTotal para retrocompatibilidade
      const shippingTotal = shippingPrice > 0
        ? shippingPrice
        : roundCurrency(Math.max(toNumber(input.shippingTotal ?? 0), 0));
      const total = roundCurrency(Math.max(subtotal - discountTotal + shippingTotal, 0));

      if (total <= 0) {
        throw new ApplicationError('Total do pedido deve ser maior que zero.');
      }

      const subtotalCents = orderItems.reduce(
        (acc, item) => acc + toCents(item.lineTotal),
        0,
      );
      const discountCents = Math.min(toCents(discountTotal), subtotalCents);
      const shippingCents = toCents(shippingTotal);
      const discountedLineCents = distributeDiscountByLine(
        orderItems.map((item) => toCents(item.lineTotal)),
        discountCents,
      );

      const cliente = user?.id
        ? await getOrCreateClienteByUserId(strapi, user)
        : null;
      const clienteId = toInteger((cliente as any)?.id);
      const orderNumber = await generateUniqueOrderNumber(strapi);

      const pedidoData: Record<string, unknown> = {
        orderNumber,
        customerEmail,
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        currency,
        items: orderItems,
        subtotal,
        discountTotal,
        shippingTotal,
        total,
      };

      const customerName = normalizeText(input.customerName ?? user?.username);
      if (customerName) pedidoData.customerName = customerName;
      if (clienteId) pedidoData.cliente = clienteId;
      if (couponCode) pedidoData.couponCode = couponCode;
      if (couponId !== null) pedidoData.coupon = couponId;
      if (input.shippingAddress !== undefined) {
        pedidoData.shippingAddress = input.shippingAddress;
      }
      if (input.billingAddress !== undefined) {
        pedidoData.billingAddress = input.billingAddress;
      }
      const notes = normalizeText(input.notes);
      if (notes) pedidoData.notes = notes;
      if (input.metadata !== undefined) {
        pedidoData.metadata = input.metadata;
      }
      if (shippingService) pedidoData.shipping_service = shippingService;
      if (shippingCarrier) pedidoData.shipping_carrier = shippingCarrier;
      if (shippingPrice > 0) pedidoData.shipping_price = shippingPrice;
      if (shippingDeadline !== null) pedidoData.shipping_deadline = shippingDeadline;
      if (recipientAddress !== null) pedidoData.recipient_address = recipientAddress;

      let pedido: any;

      try {
        pedido = await strapi.entityService.create('api::pedido.pedido', {
          data: pedidoData as any,
        });
      } catch (error) {
        const idDebugEntries = collectIdDebugEntries(pedidoData);
        const idDebug = formatIdDebugEntries(idDebugEntries);
        strapi.log.error('[checkout:create-order] snapshot', idDebug);
        throwCheckoutStepError(
          'checkout:create-order',
          `${toErrorMessage(error)} | ${idDebug}`,
        );
      }

      const orderId = parseOrderId((pedido as any)?.id);
      const orderDocumentId = normalizeText((pedido as any)?.documentId);
      if (orderId === null && !orderDocumentId) {
        throw new ApplicationError('Falha ao identificar pedido criado.');
      }

      const stripeLineItems = orderItems.map((item, index) => {
        const variantDescription = normalizeText(item.variantDescription);
        const quantity = toInteger(item.quantity) ?? 1;
        const lineNameBase = variantDescription
          ? `${item.productName} (${variantDescription})`
          : String(item.productName);
        const lineName =
          quantity > 1 ? `${lineNameBase} x${quantity}` : lineNameBase;
        const productData: Record<string, unknown> = {
          name: lineName,
        };
        const stripeImageUrl = stripeImageUrls[index];
        if (stripeImageUrl) {
          productData.images = [stripeImageUrl];
        }

        return {
          quantity: 1,
          price_data: {
            currency: currency.toLowerCase(),
            product_data: productData,
            unit_amount: discountedLineCents[index],
          },
        };
      });

      if (shippingCents > 0) {
        const freteLabel =
          shippingCarrier && shippingService
            ? `Frete — ${shippingCarrier} ${shippingService}`
            : 'Frete';
        stripeLineItems.push({
          quantity: 1,
          price_data: {
            currency: currency.toLowerCase(),
            product_data: { name: freteLabel },
            unit_amount: shippingCents,
          },
        });
      }

      const stripeTotalCents = stripeLineItems.reduce((acc, item) => {
        const unitAmount = toNumber(item.price_data?.unit_amount);
        const quantity = toNumber(item.quantity ?? 1);
        return acc + Math.round(unitAmount * quantity);
      }, 0);

      const expectedTotalCents = toCents(total);
      if (stripeTotalCents !== expectedTotalCents) {
        throw new ApplicationError(
          `Falha ao montar total no Stripe. Esperado ${fromCents(expectedTotalCents).toFixed(2)} e calculado ${fromCents(stripeTotalCents).toFixed(2)}.`,
        );
      }

      const metadata: Record<string, string> = {
        orderId: orderId !== null ? String(orderId) : orderDocumentId,
      };
      if (orderDocumentId) metadata.orderDocumentId = orderDocumentId;
      if (clienteId) metadata.clienteId = String(clienteId);
      if (user?.id) metadata.userId = String(user.id);

      // Frete e destinatário — necessários para gerar etiqueta no webhook
      if (shippingServiceId !== null) metadata.shipping_service_id = String(shippingServiceId);
      if (recipientAddress) {
        if (recipientAddress.name) metadata.recipient_name = String(recipientAddress.name);
        if (recipientAddress.cpf) metadata.recipient_cpf = String(recipientAddress.cpf);
        if (recipientAddress.phone) metadata.recipient_phone = String(recipientAddress.phone);
        if (recipientAddress.email) metadata.recipient_email = String(recipientAddress.email);
        if (recipientAddress.zipcode) metadata.recipient_zipcode = String(recipientAddress.zipcode);
        if (recipientAddress.street) metadata.recipient_street = String(recipientAddress.street);
        if (recipientAddress.number) metadata.recipient_number = String(recipientAddress.number);
        if (recipientAddress.complement) metadata.recipient_complement = String(recipientAddress.complement);
        if (recipientAddress.neighborhood) metadata.recipient_neighborhood = String(recipientAddress.neighborhood);
        if (recipientAddress.city) metadata.recipient_city = String(recipientAddress.city);
        if (recipientAddress.state) metadata.recipient_state = String(recipientAddress.state);
      }

      let session: any;

      try {
        session = await stripe.checkout.sessions.create({
          mode: 'payment',
          customer_email: customerEmail,
          client_reference_id:
            orderId !== null ? String(orderId) : orderDocumentId,
          success_url: successUrlWithSessionId,
          cancel_url: cancelUrl,
          payment_method_types: ['card'],
          line_items: stripeLineItems,
          metadata,
          payment_intent_data: {
            metadata,
          },
        });
      } catch (error) {
        throwCheckoutStepError('checkout:stripe-session', error);
      }

      const whereForUpdate =
        orderId !== null ? { id: orderId } : { documentId: orderDocumentId };

      try {
        await strapi.db.query('api::pedido.pedido').update({
          where: whereForUpdate,
          data: {
            stripeCheckoutSessionId: normalizeText(session.id) || undefined,
            stripePaymentIntentId:
              typeof session.payment_intent === 'string'
                ? session.payment_intent
                : undefined,
            stripeCustomerId:
              typeof session.customer === 'string' ? session.customer : undefined,
          },
        });
      } catch (error) {
        throwCheckoutStepError('checkout:link-session', error);
      }

      return {
        data: {
          orderId,
          orderDocumentId: orderDocumentId || null,
          orderNumber: pedido.orderNumber,
          currency,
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

    async confirmCheckoutBySessionId(payload: {
      stripeCheckoutSessionId?: string | null;
    }) {
      const sessionId = normalizeText(payload.stripeCheckoutSessionId);
      if (!sessionId) {
        throw new ApplicationError('Informe stripeCheckoutSessionId.');
      }

      const stripe = getStripeClient();
      let session: any;

      try {
        session = await stripe.checkout.sessions.retrieve(sessionId);
      } catch (error) {
        throwCheckoutStepError('checkout:retrieve-session', error);
      }

      const sessionStatus = normalizeText(session?.status);
      const paymentStatus = normalizeText(session?.payment_status);

      if (sessionStatus !== 'complete' || paymentStatus !== 'paid') {
        return {
          handled: true,
          updated: false,
          message:
            'Pagamento ainda nao confirmado no Stripe para esta sessao.',
          sessionStatus: sessionStatus || null,
          paymentStatus: paymentStatus || null,
        };
      }

      const metadata = (session?.metadata ?? {}) as Record<string, unknown>;
      const paymentMethodTypes = Array.isArray(session?.payment_method_types)
        ? session.payment_method_types
        : [];

      const result = await this.confirmPaymentFromStripe({
        orderId:
          metadata.orderId ??
          session?.client_reference_id ??
          session?.metadata?.orderId,
        stripeCheckoutSessionId: session?.id ?? null,
        stripePaymentIntentId:
          typeof session?.payment_intent === 'string'
            ? session.payment_intent
            : session?.payment_intent?.id ?? null,
        stripeCustomerId:
          typeof session?.customer === 'string'
            ? session.customer
            : session?.customer?.id ?? null,
        stripePaymentMethod: paymentMethodTypes[0] ?? null,
      });

      return {
        handled: true,
        ...result,
      };
    },

    async confirmPaymentFromStripe(payload: {
      orderId?: number | string;
      stripeCheckoutSessionId?: string | null;
      stripePaymentIntentId?: string | null;
      stripeCustomerId?: string | null;
      stripePaymentMethod?: string | null;
    }) {
      const sessionId = normalizeText(payload.stripeCheckoutSessionId);
      const paymentIntentId = normalizeText(payload.stripePaymentIntentId);

      const pedido = await findOrderByStripeReferences(strapi, payload);
      if (!pedido) {
        return { updated: false, message: 'Pedido nao identificado.' };
      }

      if (String(pedido.paymentStatus) === 'refunded') {
        return {
          updated: false,
          message: 'Pedido ja esta reembolsado. Evento ignorado.',
        };
      }

      const alreadyPaid = isPaidStatus(pedido.paymentStatus);
      if (!alreadyPaid) {
        await applyStockMovementForOrder(strapi, pedido.id, 'decrease');
      }
      const now = new Date().toISOString();

      const updated = await strapi.db.query('api::pedido.pedido').update({
        where: { id: pedido.id },
        data: {
          status: 'paid',
          paymentStatus: 'paid',
          paidAt: alreadyPaid ? undefined : now,
          stripeCheckoutSessionId: sessionId || undefined,
          stripePaymentIntentId: paymentIntentId || undefined,
          stripeCustomerId: normalizeText(payload.stripeCustomerId) || undefined,
          stripePaymentMethod: normalizeText(payload.stripePaymentMethod) || undefined,
        },
      });

      if (!alreadyPaid && pedido.coupon?.id) {
        const cupom = await strapi.db.query('api::cupom.cupom').findOne({
          where: { id: pedido.coupon.id },
          select: ['id', 'usageCount'],
        });

        if (cupom?.id) {
          const currentUsage = Number(cupom.usageCount ?? 0);
          await strapi.db.query('api::cupom.cupom').update({
            where: { id: cupom.id },
            data: { usageCount: currentUsage + 1 },
          });
        }
      }

      return { updated: true, pedido: updated };
    },

    async markPaymentFailedFromStripe(payload: {
      orderId?: number | string;
      stripeCheckoutSessionId?: string | null;
      stripePaymentIntentId?: string | null;
      stripeCustomerId?: string | null;
    }) {
      const pedido = await findOrderByStripeReferences(strapi, payload);
      if (!pedido) {
        return { updated: false, message: 'Pedido nao identificado.' };
      }

      if (isPaidStatus(pedido.paymentStatus)) {
        return {
          updated: false,
          message: 'Pedido ja pago/reembolsado. Falha ignorada.',
        };
      }

      const updated = await strapi.db.query('api::pedido.pedido').update({
        where: { id: pedido.id },
        data: {
          status: 'payment_failed',
          paymentStatus: 'failed',
          stripeCheckoutSessionId:
            normalizeText(payload.stripeCheckoutSessionId) || undefined,
          stripePaymentIntentId:
            normalizeText(payload.stripePaymentIntentId) || undefined,
          stripeCustomerId: normalizeText(payload.stripeCustomerId) || undefined,
        },
      });

      return { updated: true, pedido: updated };
    },

    async markRefundedFromStripe(payload: {
      orderId?: number | string;
      stripePaymentIntentId?: string | null;
    }) {
      const pedido = await findOrderByStripeReferences(strapi, payload);
      if (!pedido) {
        return { updated: false, message: 'Pedido nao identificado.' };
      }

      if (String(pedido.paymentStatus) === 'refunded') {
        return { updated: false, message: 'Pedido ja reembolsado.' };
      }

      if (isPaidStatus(pedido.paymentStatus)) {
        await applyStockMovementForOrder(strapi, pedido.id, 'increase');
      }

      const updated = await strapi.db.query('api::pedido.pedido').update({
        where: { id: pedido.id },
        data: {
          status: 'refunded',
          paymentStatus: 'refunded',
          stripePaymentIntentId:
            normalizeText(payload.stripePaymentIntentId) || undefined,
        },
      });

      return { updated: true, pedido: updated };
    },

    async processStripeEvent(event: any) {
      const type = String(event?.type ?? '');
      const object = event?.data?.object ?? {};

      switch (type) {
        case 'checkout.session.completed': {
          const metadata = (object.metadata ?? {}) as Record<string, unknown>;
          const paymentMethodTypes = Array.isArray(object.payment_method_types)
            ? object.payment_method_types
            : [];

          const result = await this.confirmPaymentFromStripe({
            orderId:
              metadata.orderId ??
              object.client_reference_id ??
              object.metadata?.orderId,
            stripeCheckoutSessionId: object.id ?? null,
            stripePaymentIntentId:
              typeof object.payment_intent === 'string'
                ? object.payment_intent
                : object.payment_intent?.id ?? null,
            stripeCustomerId:
              typeof object.customer === 'string'
                ? object.customer
                : object.customer?.id ?? null,
            stripePaymentMethod: paymentMethodTypes[0] ?? null,
          });

          // Melhor Envio — gera etiqueta após confirmação de pagamento.
          // Erros são logados mas NÃO relançados para não falhar o webhook.
          if (result.updated) {
            try {
              const meta = metadata as Record<string, string>;
              const serviceId = parseInt(meta.shipping_service_id ?? '', 10);
              const pedidoId = toInteger((result as any).pedido?.id);

              if (pedidoId && !isNaN(serviceId)) {
                // Re-busca o pedido com itens para obter productIds e quantidades
                const pedidoWithItems = (await strapi.db.query('api::pedido.pedido').findOne({
                  where: { id: pedidoId },
                  select: ['id'],
                  populate: { items: true },
                })) as { id: number; items?: Array<Record<string, unknown>> } | null;

                if (pedidoWithItems?.items?.length) {
                  // Busca os produtos para obter dimensões (salvas no Passo 1)
                  const shippingProducts: Array<{
                    id: number; weight: number; length: number;
                    width: number; height: number; quantity: number; insurance_value: number;
                  }> = [];

                  for (const item of pedidoWithItems.items) {
                    const productId = toInteger(item.productId);
                    const qty = toInteger(item.quantity);
                    if (!productId || !qty) continue;

                    const product = (await strapi.db.query('api::produto.produto').findOne({
                      where: { id: productId },
                      select: ['id', 'weight', 'length', 'width', 'height', 'price', 'salePrice'],
                    })) as Record<string, unknown> | null;

                    if (!product?.weight || !product?.length || !product?.width || !product?.height) {
                      throw new Error(`Produto ${productId} sem dimensões cadastradas.`);
                    }

                    shippingProducts.push({
                      id: productId,
                      weight: toNumber(product.weight),
                      length: toNumber(product.length),
                      width: toNumber(product.width),
                      height: toNumber(product.height),
                      quantity: qty,
                      insurance_value: toNumber(product.salePrice ?? product.price),
                    });
                  }

                  const toAddress = {
                    name: meta.recipient_name ?? '',
                    cpf: meta.recipient_cpf ?? '',
                    email: meta.recipient_email ?? '',
                    phone: meta.recipient_phone ?? '',
                    zipcode: meta.recipient_zipcode ?? '',
                    street: meta.recipient_street ?? '',
                    number: meta.recipient_number ?? '',
                    complement: meta.recipient_complement,
                    neighborhood: meta.recipient_neighborhood ?? '',
                    city: meta.recipient_city ?? '',
                    state: meta.recipient_state ?? '',
                  };

                  const cartId = await addToCart({
                    orderId: pedidoId,
                    serviceId,
                    toAddress,
                    products: shippingProducts,
                  });

                  await strapi.db.query('api::pedido.pedido').update({
                    where: { id: pedidoId },
                    data: { melhor_envio_cart_id: cartId },
                  });

                  const labelUrl = await generateLabel(cartId);

                  await strapi.db.query('api::pedido.pedido').update({
                    where: { id: pedidoId },
                    data: { melhor_envio_label_url: labelUrl },
                  });

                  strapi.log.info(`[melhorenvio] Etiqueta gerada para pedido ${pedidoId}: ${labelUrl}`);
                }
              }
            } catch (meError) {
              // Log sem relançar — falha no ME não deve invalidar o webhook do Stripe
              strapi.log.error('[melhorenvio] Falha ao gerar etiqueta após pagamento:', meError);
            }
          }

          return { handled: true, ...result };
        }

        case 'checkout.session.async_payment_failed': {
          const metadata = (object.metadata ?? {}) as Record<string, unknown>;
          const result = await this.markPaymentFailedFromStripe({
            orderId:
              metadata.orderId ??
              object.client_reference_id ??
              object.metadata?.orderId,
            stripeCheckoutSessionId: object.id ?? null,
            stripePaymentIntentId:
              typeof object.payment_intent === 'string'
                ? object.payment_intent
                : object.payment_intent?.id ?? null,
            stripeCustomerId:
              typeof object.customer === 'string'
                ? object.customer
                : object.customer?.id ?? null,
          });

          return { handled: true, ...result };
        }

        case 'payment_intent.payment_failed': {
          const metadata = (object.metadata ?? {}) as Record<string, unknown>;
          const result = await this.markPaymentFailedFromStripe({
            orderId: (metadata.orderId as string | number | undefined) ?? null,
            stripePaymentIntentId: object.id ?? null,
            stripeCustomerId:
              typeof object.customer === 'string'
                ? object.customer
                : object.customer?.id ?? null,
          });

          return { handled: true, ...result };
        }

        case 'charge.refunded': {
          if (!object.refunded) {
            return {
              handled: true,
              updated: false,
              message: 'Reembolso parcial recebido. Sem ajuste automatico.',
            };
          }

          const metadata = (object.metadata ?? {}) as Record<string, unknown>;
          const result = await this.markRefundedFromStripe({
            orderId: (metadata.orderId as string | number | undefined) ?? null,
            stripePaymentIntentId:
              typeof object.payment_intent === 'string'
                ? object.payment_intent
                : object.payment_intent?.id ?? null,
          });

          return { handled: true, ...result };
        }

        default:
          return { handled: false, updated: false, message: 'Evento ignorado.' };
      }
    },
  }),
);
