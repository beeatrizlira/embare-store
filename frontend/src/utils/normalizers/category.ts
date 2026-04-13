interface UnknownRecord {
  [key: string]: unknown;
}

export interface SearchSubcategoryOption {
  id: number;
  name: string;
}

export interface SearchCategoryOption {
  id: number;
  name: string;
  slug?: string;
  subcategories: SearchSubcategoryOption[];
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

function normalizeSubcategories(raw: unknown): SearchSubcategoryOption[] {
  if (!raw) return [];

  let rawList: unknown[] = [];

  if (Array.isArray(raw)) {
    rawList = raw;
  } else {
    const record = asRecord(raw);
    if (record && Array.isArray(record.data)) {
      rawList = record.data;
    }
  }

  return rawList
    .map((item) => {
      const subcategory = asRecord(item);
      if (!subcategory) return null;
      const attributes = asRecord(subcategory.attributes);
      const id = toNumber(subcategory.id);
      const name = getText(subcategory.name) ?? getText(attributes?.name);

      if (!id || !name) return null;

      return {
        id,
        name,
      };
    })
    .filter((item): item is SearchSubcategoryOption => Boolean(item));
}

export function normalizeCategories(raw: unknown): SearchCategoryOption[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item) => {
      const category = asRecord(item);
      if (!category) return null;

      const attributes = asRecord(category.attributes);
      const id = toNumber(category.id) ?? toNumber(attributes?.id);
      const name = getText(category.name) ?? getText(attributes?.name);

      if (!id || !name) return null;

      const normalized: SearchCategoryOption = {
        id,
        name,
        slug: getText(category.slug) ?? getText(attributes?.slug),
        subcategories: normalizeSubcategories(
          category.subcategorias ?? attributes?.subcategorias,
        ),
      };

      return normalized;
    })
    .filter((item): item is SearchCategoryOption => Boolean(item));
}
