import { ProductFilters } from '@/types/Strapi';
import { getNumberParam, getStringParam, SearchParams } from './queryParams';
import { parseProductSortParam } from './productSort';

/**
 * Converte os searchParams do Next.js para o seu objeto ProductFilters
 */
export function parseProductFilters(params: SearchParams): ProductFilters {
  const sortParam = getStringParam(params, 'sort');

  return {
    name: getStringParam(params, 'busca'),
    categoryId: getNumberParam(params, 'cat'),
    subCategoryId: getNumberParam(params, 'sub'),
    priceMin: getNumberParam(params, 'min'),
    priceMax: getNumberParam(params, 'max'),
    id: getNumberParam(params, 'id'),
    sort: parseProductSortParam(sortParam),
    page: getNumberParam(params, 'page') || 1,

    pageSize: getNumberParam(params, 'limit') || 12,
  };
}
