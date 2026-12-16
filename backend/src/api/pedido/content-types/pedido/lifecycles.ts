import { errors } from '@strapi/utils';

const { ApplicationError } = errors;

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

function fieldType(value: unknown): string {
  if (Array.isArray(value)) return 'array';
  if (value === null) return 'null';
  return typeof value;
}

function shortValue(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `[array:${value.length}]`;
  try {
    return JSON.stringify(value).slice(0, 180);
  } catch {
    return String(value);
  }
}

function isIdLikeKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return normalized === 'id' || normalized.endsWith('id') || normalized.endsWith('_id');
}

function isComponentPivotReference(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const source = item as Record<string, unknown>;
  return typeof source.id === 'number' && Boolean(source.__pivot);
}

function collectIdSnapshot(
  value: unknown,
  path = 'data',
  entries: string[] = [],
): string[] {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      collectIdSnapshot(item, `${path}[${index}]`, entries);
    });
    return entries;
  }

  if (!value || typeof value !== 'object') {
    return entries;
  }

  for (const [key, fieldValue] of Object.entries(value as Record<string, unknown>)) {
    const nextPath = `${path}.${key}`;

    if (isIdLikeKey(key)) {
      entries.push(`${nextPath}(${fieldType(fieldValue)})=${shortValue(fieldValue)}`);
    }

    if (key === 'shippingAddress' || key === 'billingAddress' || key === 'metadata') {
      continue;
    }

    if (Array.isArray(fieldValue) || (fieldValue && typeof fieldValue === 'object')) {
      collectIdSnapshot(fieldValue, nextPath, entries);
    }
  }

  return entries;
}

function withLifecycleContext(step: string, error: unknown, snapshotSource?: unknown): never {
  const snapshotEntries = snapshotSource
    ? collectIdSnapshot(snapshotSource)
    : [];
  const snapshot = snapshotEntries.length > 0
    ? snapshotEntries.join(' | ')
    : 'sem-campos-id';
  throw new ApplicationError(`[pedido-lifecycle:${step}] ${toErrorMessage(error)} | ${snapshot}`);
}

function extractId(field: any): number | null {
  if (!field) return null;

  const id = field?.id ?? field?.connect?.[0]?.id ?? field?.set?.[0]?.id ?? field;
  const parsed = Number(id);
  return Number.isFinite(parsed) ? parsed : null;
}

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toNullableNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toNullableInteger(value: unknown): number | null {
  const parsed = toNullableNumber(value);
  if (parsed === null) return null;
  return Number.isInteger(parsed) ? parsed : null;
}

function unwrapIdValue(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;

  const source = value as Record<string, unknown>;
  return (
    source.id ??
    source.documentId ??
    (Array.isArray(source.connect) ? (source.connect[0] as any)?.id : undefined) ??
    (Array.isArray(source.set) ? (source.set[0] as any)?.id : undefined) ??
    value
  );
}

function normalizeEmail(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase();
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

async function generateUniqueOrderNumber(excludeId?: number): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const candidate = createOrderNumberCandidate();
    const where: any = { orderNumber: candidate };
    if (excludeId) where.id = { $ne: excludeId };

    const exists = await strapi.db.query('api::pedido.pedido').findOne({
      where,
      select: ['id'],
    });

    if (!exists) return candidate;
  }

  throw new ApplicationError('Nao foi possivel gerar numero de pedido unico.');
}

async function getCurrentOrder(where: any) {
  const whereClause = where?.id
    ? { id: where.id }
    : where?.documentId
      ? { documentId: where.documentId }
      : null;

  if (!whereClause) return null;

  return strapi.db.query('api::pedido.pedido').findOne({
    where: whereClause,
    select: [
      'id',
      'orderNumber',
      'customerEmail',
      'subtotal',
      'discountTotal',
      'pixDiscount',
      'shippingTotal',
      'total',
      'currency',
    ],
    populate: ['cliente', 'items'],
  });
}

type OrderItem = {
  id?: number;
  productId?: number | null;
  productVariantId?: number | null;
  productName?: string;
  productSlug?: string;
  variantDescription?: string;
  quantity?: number | string;
  unitPrice?: number | string;
  lineTotal?: number | string;
  metadata?: unknown;
};

function normalizeString(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

async function normalizeOrderItems(rawItems: unknown): Promise<OrderItem[]> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new ApplicationError('Pedido precisa ter ao menos 1 item.');
  }

  const normalizedItems: OrderItem[] = [];

  for (const rawItem of rawItems) {
    const source = (rawItem ?? {}) as OrderItem;
    const item: OrderItem = {};

    if (source.id !== undefined) {
      item.id = toNullableInteger(unwrapIdValue(source.id)) ?? undefined;
    }

    const productId = toNullableInteger(unwrapIdValue(source.productId));
    const productVariantId = toNullableInteger(
      unwrapIdValue(source.productVariantId),
    );

    if (productId !== null) item.productId = productId;
    if (productVariantId !== null) item.productVariantId = productVariantId;

    let productName = normalizeString(source.productName);
    let productSlug = normalizeString(source.productSlug);
    let variantDescription = normalizeString(source.variantDescription);

    if ((!productName || !productSlug) && productId) {
      let produto: any;
      try {
        produto = await strapi.db.query('api::produto.produto').findOne({
          where: { id: productId },
          select: ['name', 'slug'],
        });
      } catch (error) {
        withLifecycleContext(
          'normalize-items:produto-findOne',
          error,
          { productIdRaw: source.productId, productIdParsed: productId, source },
        );
      }

      if (produto) {
        const fetchedName = normalizeString(
          (produto as any)?.name ?? (produto as any)?.attributes?.name,
        );
        const fetchedSlug = normalizeString(
          (produto as any)?.slug ?? (produto as any)?.attributes?.slug,
        );
        productName = productName || fetchedName;
        productSlug = productSlug || fetchedSlug;
      }
    }

    if (!variantDescription && productVariantId) {
      let variante: any;
      try {
        variante = await strapi.db
          .query('api::produto-variante.produto-variante')
          .findOne({
            where: { id: productVariantId },
            select: ['cor', 'tamanho'],
          });
      } catch (error) {
        withLifecycleContext(
          'normalize-items:variante-findOne',
          error,
          {
            productVariantIdRaw: source.productVariantId,
            productVariantIdParsed: productVariantId,
            source,
          },
        );
      }

      if (variante) {
        const parts = [variante.cor, variante.tamanho]
          .map((part) => normalizeString(part))
          .filter(Boolean);
        variantDescription = parts.join(' / ');
      }
    }

    if (!productName && productId) {
      productName = `Produto ${productId}`;
    }

    if (!productName) {
      throw new ApplicationError('Cada item precisa ter productName.');
    }

    const quantity = toNullableInteger(unwrapIdValue(source.quantity));
    if (quantity === null || quantity < 1) {
      throw new ApplicationError(
        `Item "${productName}": quantity deve ser inteiro maior que zero.`,
      );
    }

    const unitPrice = toNullableNumber(unwrapIdValue(source.unitPrice));
    if (unitPrice === null || unitPrice < 0) {
      throw new ApplicationError(
        `Item "${productName}": unitPrice nao pode ser negativo.`,
      );
    }

    const computedLineTotal = roundCurrency(quantity * unitPrice);
    const informedLineTotal = toNullableNumber(unwrapIdValue(source.lineTotal));
    const finalLineTotal =
      informedLineTotal === null ? computedLineTotal : roundCurrency(informedLineTotal);

    if (Math.abs(finalLineTotal - computedLineTotal) > 0.01) {
      throw new ApplicationError(
        `Item "${productName}": lineTotal invalido. Esperado ${computedLineTotal.toFixed(2)} e recebido ${finalLineTotal.toFixed(2)}.`,
      );
    }

    item.productName = productName;
    if (productSlug) item.productSlug = productSlug;
    if (variantDescription) item.variantDescription = variantDescription;
    item.quantity = quantity;
    item.unitPrice = roundCurrency(unitPrice);
    item.lineTotal = finalLineTotal;
    if (source.metadata !== undefined) item.metadata = source.metadata;

    normalizedItems.push(item);
  }

  return normalizedItems;
}

async function resolveCustomerEmail(
  data: any,
  current: any,
  clienteId: number | null,
): Promise<string> {
  const directEmail = normalizeEmail(data.customerEmail ?? current?.customerEmail);
  if (directEmail) return directEmail;

  if (!clienteId) return '';

  const cliente = await strapi.db.query('api::cliente.cliente').findOne({
    where: { id: clienteId },
    populate: { user: { select: ['email'] } },
  });

  return normalizeEmail(cliente?.user?.email);
}

async function validateAndNormalize(event: any, isUpdate = false) {

  const { data, where } = event.params;
  const current = isUpdate ? await getCurrentOrder(where) : null;
  const currentId = current?.id ?? undefined;

  const clienteId = extractId(data.cliente) ?? current?.cliente?.id ?? null;
  const customerEmail = await resolveCustomerEmail(data, current, clienteId);

  if (!customerEmail) {
    throw new ApplicationError('Email do cliente e obrigatorio no pedido.');
  }

  data.customerEmail = customerEmail;

  const currency = String(data.currency ?? current?.currency ?? 'BRL')
    .trim()
    .toUpperCase();
  if (!currency) {
    throw new ApplicationError('Moeda invalida.');
  }
  data.currency = currency;

  const hasItemsInPayload = data.items !== undefined;
  if (!isUpdate && !hasItemsInPayload) {
    throw new ApplicationError('Pedido precisa ter itens.');
  }

  let subtotalFromItems: number | null = null;
  if (hasItemsInPayload) {
    const rawItems = data.items;

    if (
      Array.isArray(rawItems) &&
      rawItems.length > 0 &&
      rawItems.every((item) => isComponentPivotReference(item))
    ) {
      // Em alguns fluxos do entityService, o lifecycle recebe apenas referências
      // de componente ({ id, __pivot }). Nesse caso, não há dados para revalidar
      // item a item e mantemos os totais já informados pelo serviço chamador.
      data.items = rawItems;
    } else {
      const normalizedItems = await normalizeOrderItems(rawItems);
      data.items = normalizedItems;
      subtotalFromItems = roundCurrency(
        normalizedItems.reduce((acc, item) => acc + toNumber(item.lineTotal), 0),
      );
    }
  }

  const subtotal =
    subtotalFromItems !== null
      ? subtotalFromItems
      : toNumber(data.subtotal ?? current?.subtotal);
  const discountTotal = toNumber(data.discountTotal ?? current?.discountTotal ?? 0);
  const pixDiscount = toNumber(data.pixDiscount ?? current?.pixDiscount ?? 0);
  const shippingTotal = toNumber(data.shippingTotal ?? current?.shippingTotal ?? 0);
  const informedTotal =
    data.total !== undefined && data.total !== null
      ? toNumber(data.total)
      : current?.total !== undefined && current?.total !== null
        ? toNumber(current.total)
        : null;

  if (subtotal < 0 || discountTotal < 0 || pixDiscount < 0 || shippingTotal < 0) {
    throw new ApplicationError('Valores monetarios do pedido nao podem ser negativos.');
  }

  if (subtotalFromItems !== null) {
    data.subtotal = subtotalFromItems;
  }

  const computedTotal = roundCurrency(
    Math.max(subtotal - discountTotal - pixDiscount + shippingTotal, 0),
  );

  if (informedTotal === null) {
    data.total = computedTotal;
  } else {
    const roundedInformed = roundCurrency(informedTotal);
    if (Math.abs(roundedInformed - computedTotal) > 0.01) {
      throw new ApplicationError(
        `Total invalido. Esperado ${computedTotal.toFixed(2)} e recebido ${roundedInformed.toFixed(2)}.`,
      );
    }

    data.total = roundedInformed;
  }

  if (!isUpdate) {
    if (!data.orderNumber) {
      data.orderNumber = await generateUniqueOrderNumber();
    } else {
      const existing = await strapi.db.query('api::pedido.pedido').findOne({
        where: { orderNumber: data.orderNumber },
        select: ['id'],
      });

      if (existing) {
        throw new ApplicationError(`Numero de pedido "${data.orderNumber}" ja existe.`);
      }
    }
  } else if (data.orderNumber && data.orderNumber !== current?.orderNumber) {
    const existing = await strapi.db.query('api::pedido.pedido').findOne({
      where: { orderNumber: data.orderNumber, id: { $ne: currentId } },
      select: ['id'],
    });

    if (existing) {
      throw new ApplicationError(`Numero de pedido "${data.orderNumber}" ja existe.`);
    }
  }
}

export default {
  async beforeCreate(event: any) {
    try {
      await validateAndNormalize(event, false);
    } catch (error) {
      withLifecycleContext('beforeCreate', error, event?.params?.data);
    }
  },
  async beforeUpdate(event: any) {
    try {
      await validateAndNormalize(event, true);
    } catch (error) {
      withLifecycleContext('beforeUpdate', error, event?.params?.data);
    }
  },
};
