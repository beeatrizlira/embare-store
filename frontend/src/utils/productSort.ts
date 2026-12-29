import { ProductSort } from '@/types/Strapi';

export const PRODUCT_SORT_OPTIONS = [
  { value: '', label: 'Mais relevantes' },
  { value: 'price-asc', label: 'Menor preço' },
  { value: 'price-desc', label: 'Maior preço' },
  { value: 'name-asc', label: 'Alfabética A-Z' },
  { value: 'name-desc', label: 'Alfabética Z-A' },
] as const;

export type ProductSortParam = (typeof PRODUCT_SORT_OPTIONS)[number]['value'];

const PRODUCT_SORT_PARAM_TO_STRAPI = {
  'price-asc': 'price:asc',
  'price-desc': 'price:desc',
  'name-asc': 'name:asc',
  'name-desc': 'name:desc',
} as const satisfies Record<string, ProductSort>;

export function parseProductSortParam(value?: string): ProductSort | undefined {
  if (!value) return undefined;
  return PRODUCT_SORT_PARAM_TO_STRAPI[
    value as keyof typeof PRODUCT_SORT_PARAM_TO_STRAPI
  ];
}

export function isProductSortParam(value: string): value is ProductSortParam {
  return PRODUCT_SORT_OPTIONS.some((option) => option.value === value);
}
