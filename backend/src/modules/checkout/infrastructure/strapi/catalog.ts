import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import type { CartItem } from '../../../../utils/cart';
import { Money } from '../../domain/money';
import type { PricedLine, ProductCatalog } from '../../application/ports';

const { ApplicationError } = errors;

type Row = Record<string, any>;

export interface PricedOrderItem {
  productId: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  productName: string;
  productSlug?: string;
  variantDescription?: string;
  productVariantId?: number;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function pickUnitPrice(product: Row, variant: Row | null): number | null {
  for (const value of [variant?.salePrice, variant?.price, product.salePrice, product.price]) {
    const price = roundCurrency(toNumber(value));
    if (price > 0) return price;
  }
  return null;
}

function validateStockOrFail(stockValue: unknown, requestedQuantity: number, label: string) {
  if (stockValue === null || stockValue === undefined || stockValue === '') return;
  const stock = Number(stockValue);
  if (!Number.isInteger(stock)) return;
  if (requestedQuantity > stock) {
    throw new ApplicationError(`Estoque insuficiente para ${label}. Disponivel: ${stock}.`);
  }
}

function buildVariantDescription(variant: Row | null): string {
  if (!variant) return '';
  return [variant.cor, variant.tamanho].map(text).filter(Boolean).join(' / ');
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
  return text((value as Row).url);
}

function toPublicMediaUrl(path: string, publicBaseUrl: string): string {
  const normalizedPath = text(path);
  if (!normalizedPath) return '';
  if (normalizedPath.startsWith('http://') || normalizedPath.startsWith('https://')) return normalizedPath;
  if (!publicBaseUrl) return '';
  try {
    return new URL(normalizedPath, `${publicBaseUrl}/`).toString();
  } catch {
    return '';
  }
}

export function resolvePublicAssetBaseUrl(env: Record<string, string | undefined>): string {
  const explicit = text(env.STRAPI_PUBLIC_URL ?? env.PUBLIC_URL).replace(/\/+$/, '');
  if (explicit) return explicit;

  for (const candidate of [env.STRIPE_SUCCESS_URL, env.STRIPE_CANCEL_URL]) {
    const normalized = text(candidate);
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

export async function buildPricedOrderItems(
  strapi: Core.Strapi,
  cartItems: CartItem[],
  publicBaseUrl: string,
): Promise<{ items: PricedOrderItem[]; stripeImageUrls: Array<string | null> }> {
  const items: PricedOrderItem[] = [];
  const stripeImageUrls: Array<string | null> = [];

  for (const item of cartItems) {
    const product = (await strapi.db.query('api::produto.produto' as any).findOne({
      where: { id: item.productId },
      select: ['id', 'name', 'slug', 'price', 'salePrice', 'stock', 'publishedAt'],
      populate: { images: { select: ['url'] } },
    })) as Row | null;

    if (!product) throw new ApplicationError(`Produto ${item.productId} nao encontrado.`);
    if (!product.publishedAt) throw new ApplicationError(`Produto "${product.name}" nao esta publicado.`);

    let variant: Row | null = null;
    if (item.productVariantId) {
      variant = (await strapi.db.query('api::produto-variante.produto-variante' as any).findOne({
        where: { id: item.productVariantId, produto: { id: item.productId } },
        select: ['id', 'price', 'salePrice', 'stock', 'cor', 'tamanho', 'publishedAt'],
        populate: { images: { select: ['url'] } },
      })) as Row | null;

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
    const productName = text(product.name) || `Produto ${product.id}`;

    validateStockOrFail(
      variant ? variant.stock : product.stock,
      item.quantity,
      variantDescription ? `${productName} (${variantDescription})` : productName,
    );

    const orderItem: PricedOrderItem = {
      productId: product.id,
      quantity: item.quantity,
      unitPrice,
      lineTotal: roundCurrency(item.quantity * unitPrice),
      productName,
    };
    const productSlug = text(product.slug);
    if (productSlug) orderItem.productSlug = productSlug;
    if (variantDescription) orderItem.variantDescription = variantDescription;
    if (variant) orderItem.productVariantId = variant.id;

    const mediaPath = extractFirstMediaPath(variant?.images) || extractFirstMediaPath(product.images);
    stripeImageUrls.push(toPublicMediaUrl(mediaPath, publicBaseUrl) || null);
    items.push(orderItem);
  }

  return { items, stripeImageUrls };
}

export class StrapiCatalog implements ProductCatalog {
  constructor(
    private readonly strapi: Core.Strapi,
    private readonly publicBaseUrl: string,
  ) {}

  async price(cartItems: CartItem[]): Promise<PricedLine[]> {
    const { items, stripeImageUrls } = await buildPricedOrderItems(this.strapi, cartItems, this.publicBaseUrl);
    return items.map((item, index) => ({
      productId: item.productId,
      variantId: item.productVariantId ?? null,
      name: item.productName,
      ...(item.productSlug ? { slug: item.productSlug } : {}),
      ...(item.variantDescription ? { variantDescription: item.variantDescription } : {}),
      quantity: item.quantity,
      unitPrice: Money.fromReais(item.unitPrice),
      lineTotal: Money.fromReais(item.lineTotal),
      ...(stripeImageUrls[index] ? { imageUrl: stripeImageUrls[index] as string } : {}),
    }));
  }
}
