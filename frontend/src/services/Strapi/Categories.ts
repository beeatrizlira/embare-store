// services/categoryService.ts
import { Category, StrapiResponse } from '@/types/Strapi';
import qs from 'qs';
import { toCategorySlug } from '@/utils/categorySlug';

const STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';


export async function getCategories(): Promise<StrapiResponse<Category>> {
  const query = qs.stringify(
    {
      populate: {
        cover: {
          fields: ['url', 'width', 'height'],
        },
        subcategorias: {
          populate: {
            cover: {
              fields: ['url', 'width', 'height'],
            },
          },
        },
      },
      sort: ['name:asc'],
    },
    {
      encodeValuesOnly: true,
    },
  );

  const url = `${STRAPI_URL}/api/categorias?${query}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
    cache: 'no-cache'
  });

  if (!res.ok) {
    throw new Error(`Erro ao buscar categorias: ${res.statusText}`);
  }

  return res.json();
}

export async function getCategoryBySlug(
  slug: string,
): Promise<Category | undefined> {
  const normalizedSlug = toCategorySlug(decodeURIComponent(slug));
  const categoriesResponse = await getCategories();

  return categoriesResponse.data.find((category) => {
    const rawSlug =
      (category as { slug?: string; attributes?: { slug?: string } }).slug ??
      category.attributes?.slug;
    const rawName =
      (category as { name?: string; attributes?: { name?: string } }).name ??
      category.attributes?.name;

    const categorySlug = rawSlug
      ? toCategorySlug(rawSlug)
      : rawName
        ? toCategorySlug(rawName)
        : '';

    return categorySlug === normalizedSlug;
  });
}
