// types/product.ts

export interface StrapiImage {
  id: number;
  attributes: {
    url: string;
    width: number;
    height: number;
    alternativeText: string | null;
  };
}

export interface Variant {
  id: number;
  attributes: {
    // Campos da sua variante
    sku?: string;
    size?: string;
    color?: string;
  };
}

export interface ProductAttributes {
  name: string;
  price: number;
  salePrice: number | null;
  stock: number;
  description: string; // Vem como markdown ou html dependendo do editor
  // RELACIONAMENTOS
  documentId: string;
  images: StrapiImage['attributes'][];
  categoria: {
    data: Category | null;
  };
  subcategoria: {
    data: Category | null;
  };
  produto_variantes: {
    data: Variant[];
  };
}

export interface Product {
  id: number;
  attributes: ProductAttributes;
}

// Resposta padrão do Strapi v4
export interface StrapiResponse<T> {
  data: T[];
  meta: {
    pagination: {
      page: number;
      pageSize: number;
      pageCount: number;
      total: number;
    };
  };
}

export interface SubCategoryAttributes {
  name: string;
  cover: {
    data: StrapiImage | null;
  };
}

export interface SubCategory {
  id: number;
  attributes: SubCategoryAttributes;
}

export interface CategoryAttributes {
  name: string;
  slug?: string;
  cover: {
    data: StrapiImage | null;
  };
  // Aqui está a mágica: a lista de subcategorias vem dentro da categoria
  subcategorias: {
    data: SubCategory[];
  };
}

export interface Category {
  id: number;
  attributes: CategoryAttributes;
}

// types/product.ts (Adicione isso)

export interface ProductFilters {
  name?: string;
  priceMin?: number;
  priceMax?: number;
  categoryId?: number;
  subCategoryId?: number;
  id?: number;
  sort?: ProductSort;
  page?: number;
  pageSize?: number;
}

export type ProductSort = 'price:asc' | 'price:desc' | 'name:asc' | 'name:desc';

export interface Categoria {
  id: number;
  name: string;
  slug?: string;
}

export interface Subcategoria {
  id: number;
  name: string;
  slug?: string;
}

export interface ProductVariant {
  id: number;
  name?: string;
  price?: number;
  stock?: number;
}

export interface Collection {
  id: number;
  title: string;
  slug: string;
  description?: string;
  cover?: StrapiImage['attributes'] | null;
  products: Product['attributes'][];
}
