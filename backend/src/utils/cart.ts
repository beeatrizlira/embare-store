import { errors } from '@strapi/utils';

const { ApplicationError } = errors;

export const MAX_CART_LINES = 30;
export const MAX_ITEM_QUANTITY = 20;

export type CartItem = {
  productId: number;
  productVariantId: number | null;
  quantity: number;
};

function toPositiveInteger(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function normalizeCartItems(rawItems: unknown): CartItem[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new ApplicationError('Envie ao menos 1 item no carrinho.');
  }

  if (rawItems.length > MAX_CART_LINES) {
    throw new ApplicationError(`O carrinho aceita no maximo ${MAX_CART_LINES} itens.`);
  }

  const merged = new Map<string, CartItem>();

  for (const rawItem of rawItems) {
    const item = (rawItem ?? {}) as Record<string, unknown>;
    const productId = toPositiveInteger(item.productId);
    const productVariantId = toPositiveInteger(item.productVariantId);
    const quantity = toPositiveInteger(item.quantity);

    if (!productId) {
      throw new ApplicationError('Cada item precisa de productId valido.');
    }

    if (!quantity) {
      throw new ApplicationError(`Quantidade invalida para productId ${productId}.`);
    }

    const key = `${productId}:${productVariantId ?? 0}`;
    const current = merged.get(key);
    const nextQuantity = (current?.quantity ?? 0) + quantity;

    if (nextQuantity > MAX_ITEM_QUANTITY) {
      throw new ApplicationError(
        `Quantidade maxima por item: ${MAX_ITEM_QUANTITY} unidades.`,
      );
    }

    merged.set(key, { productId, productVariantId, quantity: nextQuantity });
  }

  return Array.from(merged.values());
}
