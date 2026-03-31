interface UnknownRecord {
  [key: string]: unknown;
}

export interface ProductImage {
  id?: number;
  url: string;
  width?: number;
  height?: number;
  alternativeText?: string | null;
}

export interface ProductVariantNormalized {
  id: number;
  slug?: string;
  cor?: string;
  tamanho?: string;
  price?: number;
  salePrice?: number | null;
  stock?: number;
  images: ProductImage[];
}

export interface ProductNormalized {
  id: number;
  documentId: string;
  slug?: string;
  name: string;
  price: number;
  salePrice?: number | null;
  stock?: number;
  description?: string;
  categoriaName?: string;
  subcategoriaName?: string;
  images: ProductImage[];
  variants: ProductVariantNormalized[];
}

function asRecord(value: unknown): UnknownRecord | undefined {
  if (!value || typeof value !== 'object') return undefined;
  return value as UnknownRecord;
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function getText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function normalizeMediaItem(raw: unknown): ProductImage | null {
  const media = asRecord(raw);
  if (!media) return null;

  const attributes = asRecord(media.attributes);
  const url = getText(media.url) ?? getText(attributes?.url);

  if (!url) return null;

  return {
    id: toNumber(media.id),
    url,
    width: toNumber(media.width) ?? toNumber(attributes?.width),
    height: toNumber(media.height) ?? toNumber(attributes?.height),
    alternativeText:
      (getText(media.alternativeText) ?? getText(attributes?.alternativeText)) || null,
  };
}

function normalizeMediaList(raw: unknown): ProductImage[] {
  if (!raw) return [];

  if (Array.isArray(raw)) {
    return raw
      .map((item) => normalizeMediaItem(item))
      .filter((item): item is ProductImage => Boolean(item));
  }

  const record = asRecord(raw);
  if (!record) return [];

  if (Array.isArray(record.data)) {
    return record.data
      .map((item) => normalizeMediaItem(item))
      .filter((item): item is ProductImage => Boolean(item));
  }

  const single = normalizeMediaItem(record);
  return single ? [single] : [];
}

function getRelationName(relationRaw: unknown): string | undefined {
  const relation = asRecord(relationRaw);
  if (!relation) return undefined;

  const directName = getText(relation.name);
  if (directName) return directName;

  const relationData = asRecord(relation.data);
  if (!relationData) return undefined;

  return (
    getText(relationData.name) ??
    getText(asRecord(relationData.attributes)?.name)
  );
}

function normalizeVariant(raw: unknown): ProductVariantNormalized | null {
  const variant = asRecord(raw);
  if (!variant) return null;

  const attributes = asRecord(variant.attributes);
  const id = toNumber(variant.id) ?? toNumber(attributes?.id);
  if (!id) return null;

  const images = normalizeMediaList(variant.images ?? attributes?.images);

  return {
    id,
    slug: getText(variant.slug) ?? getText(attributes?.slug),
    cor: getText(variant.cor) ?? getText(attributes?.cor),
    tamanho: getText(variant.tamanho) ?? getText(attributes?.tamanho),
    price: toNumber(variant.price) ?? toNumber(attributes?.price),
    salePrice:
      toNumber(variant.salePrice) ??
      toNumber(attributes?.salePrice) ??
      null,
    stock: toNumber(variant.stock) ?? toNumber(attributes?.stock),
    images,
  };
}

function normalizeVariants(raw: unknown): ProductVariantNormalized[] {
  if (!raw) return [];

  if (Array.isArray(raw)) {
    return raw
      .map((variant) => normalizeVariant(variant))
      .filter((variant): variant is ProductVariantNormalized => Boolean(variant));
  }

  const record = asRecord(raw);
  if (!record) return [];

  if (Array.isArray(record.data)) {
    return record.data
      .map((variant) => normalizeVariant(variant))
      .filter((variant): variant is ProductVariantNormalized => Boolean(variant));
  }

  return [];
}

export function normalizeProduct(raw: unknown): ProductNormalized | null {
  const product = asRecord(raw);
  if (!product) return null;

  const attributes = asRecord(product.attributes);

  const id = toNumber(product.id) ?? toNumber(attributes?.id);
  const documentId =
    getText(product.documentId) ?? getText(attributes?.documentId);
  const slug = getText(product.slug) ?? getText(attributes?.slug);
  const name = getText(product.name) ?? getText(attributes?.name);
  const price = toNumber(product.price) ?? toNumber(attributes?.price);

  if (!id || !documentId || !name || price === undefined) {
    return null;
  }

  return {
    id,
    documentId,
    slug,
    name,
    price,
    salePrice:
      toNumber(product.salePrice) ??
      toNumber(attributes?.salePrice) ??
      null,
    stock: toNumber(product.stock) ?? toNumber(attributes?.stock),
    description:
      getText(product.description) ?? getText(attributes?.description),
    categoriaName: getRelationName(product.categoria ?? attributes?.categoria),
    subcategoriaName: getRelationName(
      product.subcategoria ?? attributes?.subcategoria,
    ),
    images: normalizeMediaList(product.images ?? attributes?.images),
    variants: normalizeVariants(
      product.produto_variantes ?? attributes?.produto_variantes,
    ),
  };
}
