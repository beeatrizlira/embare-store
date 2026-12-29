import type { Core } from '@strapi/strapi';
import { accountEmailWarnings } from './modules/accounts/infrastructure/container';
import { configureAccounts } from './modules/accounts/infrastructure/strapi/configure-accounts';
import { emailConfigWarnings } from './modules/order-emails/infrastructure/container';
import { ordersAdminRouter } from './modules/orders/infrastructure/http/admin-routes';

const LEGACY_ORDER_ITEMS_TABLE = 'pedidos_itens';
const LEGACY_MIGRATION_KEY = 'pedido-items-to-component-v1';

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toNullableInteger(value: unknown): number | null {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return null;
  return parsed;
}

function normalizeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function pickFirst<T = unknown>(row: Record<string, unknown>, keys: string[]): T | null {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null) {
      return value as T;
    }
  }

  return null;
}

function getLegacyOrderId(row: Record<string, unknown>): number | null {
  return (
    toNullableInteger(pickFirst(row, ['pedido_id', 'pedidoId', 'pedido'])) ?? null
  );
}

function mapLegacyItem(row: Record<string, unknown>) {
  const productId = toNullableInteger(
    pickFirst(row, ['produto_id', 'produtoId', 'produto']),
  );
  const productVariantId = toNullableInteger(
    pickFirst(row, [
      'produto_variante_id',
      'produtoVarianteId',
      'produto_variante',
      'produtoVariante',
    ]),
  );

  const productName = normalizeText(
    pickFirst(row, ['product_name', 'productName']) ??
      (productId ? `Produto #${productId}` : ''),
  );

  if (!productName) {
    return null;
  }

  const quantity = toNullableInteger(pickFirst(row, ['quantity'])) ?? 0;
  if (quantity < 1) {
    return null;
  }

  const unitPrice = toNumber(pickFirst(row, ['unit_price', 'unitPrice']) ?? 0);
  if (unitPrice < 0) {
    return null;
  }

  const computedLineTotal = roundCurrency(quantity * unitPrice);
  const lineTotal = roundCurrency(
    toNumber(pickFirst(row, ['line_total', 'lineTotal']) ?? computedLineTotal),
  );

  if (Math.abs(lineTotal - computedLineTotal) > 0.01) {
    return null;
  }

  const mapped: Record<string, unknown> = {
    productName,
    quantity,
    unitPrice: roundCurrency(unitPrice),
    lineTotal,
  };

  const productSlug = normalizeText(
    pickFirst(row, ['product_slug', 'productSlug']) ?? '',
  );
  if (productSlug) mapped.productSlug = productSlug;

  const variantDescription = normalizeText(
    pickFirst(row, ['variant_description', 'variantDescription']) ?? '',
  );
  if (variantDescription) mapped.variantDescription = variantDescription;

  if (productId !== null) mapped.productId = productId;
  if (productVariantId !== null) mapped.productVariantId = productVariantId;

  const metadata = pickFirst(row, ['metadata']);
  if (metadata !== null) mapped.metadata = metadata;

  return mapped;
}

async function migrateLegacyOrderItems(strapi: any) {
  const store = strapi.store({ type: 'core', name: 'custom-migrations' });
  const alreadyDone = await store.get({ key: LEGACY_MIGRATION_KEY });

  if (alreadyDone) {
    return;
  }

  const knex = strapi.db.connection;
  const hasLegacyTable = await knex.schema.hasTable(LEGACY_ORDER_ITEMS_TABLE);
  if (!hasLegacyTable) {
    await store.set({
      key: LEGACY_MIGRATION_KEY,
      value: {
        skipped: true,
        reason: `Tabela ${LEGACY_ORDER_ITEMS_TABLE} não encontrada.`,
        doneAt: new Date().toISOString(),
      },
    });
    return;
  }

  const rows = (await knex(LEGACY_ORDER_ITEMS_TABLE)
    .select('*')
    .orderBy('id', 'asc')) as Array<Record<string, unknown>>;

  if (rows.length === 0) {
    await store.set({
      key: LEGACY_MIGRATION_KEY,
      value: {
        skipped: true,
        reason: 'Sem dados para migrar.',
        doneAt: new Date().toISOString(),
      },
    });
    return;
  }

  const grouped = new Map<number, Array<Record<string, unknown>>>();

  for (const row of rows) {
    const orderId = getLegacyOrderId(row);
    if (!orderId) continue;

    const current = grouped.get(orderId) ?? [];
    current.push(row);
    grouped.set(orderId, current);
  }

  let migratedOrders = 0;
  let skippedOrders = 0;
  let failedOrders = 0;

  for (const [orderId, oldItems] of grouped.entries()) {
    try {
      const order = await strapi.db.query('api::pedido.pedido').findOne({
        where: { id: orderId },
        select: ['id', 'discountTotal', 'shippingTotal'],
        populate: ['items'],
      });

      if (!order) {
        skippedOrders += 1;
        continue;
      }

      if (Array.isArray(order.items) && order.items.length > 0) {
        skippedOrders += 1;
        continue;
      }

      const mappedItems = oldItems.map(mapLegacyItem).filter(Boolean);

      if (mappedItems.length === 0) {
        skippedOrders += 1;
        continue;
      }

      const subtotal = roundCurrency(
        mappedItems.reduce(
          (acc, item) => acc + toNumber((item as any).lineTotal),
          0,
        ),
      );
      const discountTotal = roundCurrency(toNumber(order.discountTotal ?? 0));
      const shippingTotal = roundCurrency(toNumber(order.shippingTotal ?? 0));
      const total = roundCurrency(
        Math.max(subtotal - discountTotal + shippingTotal, 0),
      );

      await strapi.db.query('api::pedido.pedido').update({
        where: { id: orderId },
        data: {
          items: mappedItems,
          subtotal,
          total,
        },
      });

      migratedOrders += 1;
    } catch (error) {
      failedOrders += 1;
      strapi.log.error(
        `[migration] Falha ao migrar itens legados do pedido ${orderId}.`,
      );
      strapi.log.error(error);
    }
  }

  if (failedOrders > 0) {
    strapi.log.warn(
      `[migration] ${failedOrders} pedido(s) falharam na migração de itens legados. A migração não foi marcada como concluída para permitir rerun.`,
    );
    return;
  }

  await store.set({
    key: LEGACY_MIGRATION_KEY,
    value: {
      doneAt: new Date().toISOString(),
      sourceRows: rows.length,
      sourceOrders: grouped.size,
      migratedOrders,
      skippedOrders,
    },
  });

  strapi.log.info(
    `[migration] pedido-items -> pedido.items concluída. Migrados: ${migratedOrders}. Pulados: ${skippedOrders}.`,
  );
}

export default {
  /**
   * An asynchronous register function that runs before
   * your application is initialized.
   *
   * This gives you an opportunity to extend code.
   */
  register({ strapi }: { strapi: Core.Strapi }) {
    if (strapi.config.get('server.proxy.koa')) strapi.server.app.maxIpsCount = 1;
    strapi.server.routes(ordersAdminRouter(strapi));
  },

  /**
   * An asynchronous bootstrap function that runs before
   * your application gets started.
   *
   * This gives you an opportunity to set up your data model,
   * run jobs, or perform some special logic.
   */
  async bootstrap({ strapi }: { strapi: any }) {
    await migrateLegacyOrderItems(strapi);
    for (const warning of emailConfigWarnings(process.env)) strapi.log.warn(warning);
    await configureAccounts(strapi);
    for (const warning of accountEmailWarnings(process.env)) strapi.log.warn(warning);
  },
};
