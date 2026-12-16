import type { Core } from '@strapi/strapi';

type StockUid = 'api::produto.produto' | 'api::produto-variante.produto-variante';

export type StockShortage = {
  label: string;
  requested: number;
  available: number;
};

export class StockShortageError extends Error {
  constructor(public readonly shortages: StockShortage[]) {
    super(
      shortages
        .map((s) => `${s.label}: pedido ${s.requested}, disponivel ${s.available}`)
        .join('; '),
    );
    this.name = 'StockShortageError';
  }
}

type OrderItem = {
  productId?: unknown;
  productVariantId?: unknown;
  productName?: unknown;
  variantDescription?: unknown;
  quantity?: unknown;
};

function toPositiveInteger(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function tableOf(strapi: Core.Strapi, uid: string) {
  const meta = strapi.db.metadata.get(uid as any);
  const column = (attribute: string): string =>
    (meta.attributes[attribute] as { columnName?: string } | undefined)?.columnName ?? attribute;
  return { name: meta.tableName, column };
}

async function moveStock(
  strapi: Core.Strapi,
  trx: any,
  uid: StockUid,
  entityId: number,
  delta: number,
): Promise<{ managed: boolean; ok: boolean; available: number }> {
  const knex = strapi.db.connection;
  const table = tableOf(strapi, uid);
  const stock = table.column('stock');
  const documentId = table.column('documentId');

  const row = await knex(table.name)
    .transacting(trx)
    .where('id', entityId)
    .first('id', stock, documentId);

  if (!row || row[stock] === null || row[stock] === undefined) {
    return { managed: false, ok: true, available: 0 };
  }

  const query = knex(table.name).transacting(trx).where('id', entityId);
  const affected =
    delta < 0
      ? await query.where(stock, '>=', -delta).decrement(stock, -delta)
      : await query.increment(stock, delta);

  if (!affected) {
    return { managed: true, ok: false, available: Number(row[stock]) };
  }

  const updated = await knex(table.name).transacting(trx).where('id', entityId).first(stock);

  if (row[documentId]) {
    await knex(table.name)
      .transacting(trx)
      .where(documentId, row[documentId])
      .whereNot('id', entityId)
      .update({ [stock]: updated[stock] });
  }

  return { managed: true, ok: true, available: Number(updated[stock]) };
}

export async function applyOrderStock(
  strapi: Core.Strapi,
  trx: any,
  items: OrderItem[],
  direction: 'decrease' | 'increase',
) {
  const shortages: StockShortage[] = [];

  for (const item of items) {
    const quantity = toPositiveInteger(item.quantity);
    if (!quantity) continue;

    const variantId = toPositiveInteger(item.productVariantId);
    const productId = toPositiveInteger(item.productId);
    const uid: StockUid = variantId ? 'api::produto-variante.produto-variante' : 'api::produto.produto';
    const entityId = variantId ?? productId;
    if (!entityId) continue;

    const delta = direction === 'decrease' ? -quantity : quantity;
    const result = await moveStock(strapi, trx, uid, entityId, delta);

    if (!result.ok) {
      const label = [item.productName, item.variantDescription].filter(Boolean).join(' / ');
      shortages.push({
        label: label || `item ${entityId}`,
        requested: quantity,
        available: result.available,
      });
    }
  }

  if (shortages.length > 0) {
    throw new StockShortageError(shortages);
  }
}

export async function registerCouponUsage(
  strapi: Core.Strapi,
  trx: any,
  couponId: number,
): Promise<boolean> {
  const knex = strapi.db.connection;
  const table = tableOf(strapi, 'api::cupom.cupom');
  const count = table.column('usageCount');
  const limit = table.column('usageLimit');

  const affected = await knex(table.name)
    .transacting(trx)
    .where('id', couponId)
    .where((q: any) => q.whereNull(limit).orWhereRaw('coalesce(??, 0) < ??', [count, limit]))
    .update({ [count]: knex.raw('coalesce(??, 0) + 1', [count]) });

  return affected > 0;
}

export async function releaseCouponUsage(strapi: Core.Strapi, trx: any, couponId: number) {
  const knex = strapi.db.connection;
  const table = tableOf(strapi, 'api::cupom.cupom');
  const count = table.column('usageCount');

  await knex(table.name)
    .transacting(trx)
    .where('id', couponId)
    .where(count, '>', 0)
    .decrement(count, 1);
}
