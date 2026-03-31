// services/productService.ts
import { Product, ProductFilters, StrapiResponse } from '@/types/Strapi';
import qs from 'qs';
import {
  normalizeProduct,
  ProductNormalized,
} from '@/utils/normalizers/product';

const STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';

interface StrapiQueryFilters {
  name?: {
    $containsi: string;
  };
  id?: {
    $eq: number;
  };
  price?: {
    $gte?: number;
    $lte?: number;
  };
  categoria?: {
    id: {
      $eq: number;
    };
  };
  subcategoria?: {
    id: {
      $eq: number;
    };
  };
}
export async function getProducts(
  filters?: ProductFilters,
): Promise<StrapiResponse<Product['attributes']>> {
  const strapiFilters: StrapiQueryFilters = {};

  if (filters) {
    // ... (lógica dos filtros anteriores: name, id, price, categoria...)
    // Mantenha igual ao que já fizemos
    if (filters.name) strapiFilters.name = { $containsi: filters.name };
    if (filters.id) strapiFilters.id = { $eq: filters.id };
    if (filters.categoryId)
      strapiFilters.categoria = { id: { $eq: filters.categoryId } };
    if (filters.subCategoryId)
      strapiFilters.subcategoria = { id: { $eq: filters.subCategoryId } };

    if (filters.priceMin !== undefined || filters.priceMax !== undefined) {
      strapiFilters.price = {};
      if (filters.priceMin !== undefined)
        strapiFilters.price.$gte = filters.priceMin;
      if (filters.priceMax !== undefined)
        strapiFilters.price.$lte = filters.priceMax;
    }
  }

  const query = qs.stringify(
    {
      populate: ['images', 'categoria', 'subcategoria', 'produto_variantes'],
      filters: strapiFilters,
      sort: filters?.sort ? [filters.sort] : undefined,
      // ADICIONADO: Configuração de Paginação
      pagination: {
        page: filters?.page || 1,
        pageSize: filters?.pageSize || 12,
      },
    },
    {
      encodeValuesOnly: true,
    },
  );

  const url = `${STRAPI_URL}/api/produtos?${query}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
    next: { revalidate: 60 },
  });

  if (!res.ok) {
    throw new Error(`Erro ao buscar produtos filtrados.`);
  }

  return res.json();
}

async function querySingleProductByFilter(
  filters: Record<string, unknown>,
): Promise<ProductNormalized | null> {
  const query = qs.stringify(
    {
      filters,
      populate: {
        images: true,
        categoria: true,
        subcategoria: true,
        produto_variantes: {
          populate: {
            images: true,
          },
        },
      },
      pagination: {
        page: 1,
        pageSize: 1,
      },
    },
    {
      encodeValuesOnly: true,
    },
  );

  const url = `${STRAPI_URL}/api/produtos?${query}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error('Erro ao buscar detalhes do produto.');
  }

  const payload = await res.json();
  const productRaw = Array.isArray(payload?.data) ? payload.data[0] : null;
  if (!productRaw) return null;
  console.log(productRaw)
  return normalizeProduct(productRaw);
}

export async function getProductBySlugOrDocumentId(
  slugOrDocumentId: string,
): Promise<ProductNormalized | null> {
  try {
    const byDocumentId = await querySingleProductByFilter({
      documentId: {
        $eq: slugOrDocumentId,
      },
    });

    if (byDocumentId) {
      return byDocumentId;
    }
  } catch {
    // continua para tentativa por slug
  }

  try {
    const bySlug = await querySingleProductByFilter({
      slug: {
        $eq: slugOrDocumentId,
      },
    });

    if (bySlug) {
      return bySlug;
    }
  } catch {
    // se slug ainda nao existir/publicado no schema, evita quebrar a pagina
  }

  return null;
}
