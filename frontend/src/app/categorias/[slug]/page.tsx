import CatalogFilters, {
  CatalogFilterSection,
} from '@/components/CatalogFilters';
import CategoryFilters from '@/components/CategoryFilters';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import Pagination from '@/components/Pagination';
import ProductCard from '@/components/ProductCard';
import { getCategoryBySlug } from '@/services/Strapi/Categories';
import { getProducts } from '@/services/Strapi/Product';
import { parseProductFilters } from '@/utils/ProductQuery';
import { getStringParam, SearchParams } from '@/utils/queryParams';
import { isProductSortParam, ProductSortParam } from '@/utils/productSort';
import { notFound } from 'next/navigation';
import styles from './styles.module.scss';

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}

interface SubcategoryOption {
  id: number;
  name: string;
}

function extractSubcategories(category: unknown): SubcategoryOption[] {
  const source = category as {
    subcategorias?: unknown;
    attributes?: { subcategorias?: unknown };
  };

  const directSubcategories = source.subcategorias;
  const nestedSubcategories = source.attributes?.subcategorias;

  let rawSubcategories: unknown[] = [];

  if (Array.isArray(directSubcategories)) {
    rawSubcategories = directSubcategories;
  } else if (
    directSubcategories &&
    typeof directSubcategories === 'object' &&
    Array.isArray(
      (directSubcategories as { data?: unknown[] }).data,
    )
  ) {
    rawSubcategories = (directSubcategories as { data: unknown[] }).data;
  } else if (Array.isArray(nestedSubcategories)) {
    rawSubcategories = nestedSubcategories;
  } else if (
    nestedSubcategories &&
    typeof nestedSubcategories === 'object' &&
    Array.isArray((nestedSubcategories as { data?: unknown[] }).data)
  ) {
    rawSubcategories = (nestedSubcategories as { data: unknown[] }).data;
  }

  return rawSubcategories
    .map((sub) => {
      const parsedSubcategory = sub as {
        id?: number;
        name?: string;
        attributes?: {
          name?: string;
        };
      };

      const id = Number(parsedSubcategory.id);
      const name = parsedSubcategory.name ?? parsedSubcategory.attributes?.name;

      if (!id || !name) {
        return null;
      }

      return { id, name };
    })
    .filter((sub): sub is SubcategoryOption => Boolean(sub));
}

export default async function CategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  const [{ slug }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);

  const category = await getCategoryBySlug(slug);

  if (!category) {
    notFound();
  }

  const categoryName =
    (category as { name?: string; attributes?: { name?: string } }).name ??
    category.attributes?.name ??
    'Categoria';

  const parsedFilters = parseProductFilters(resolvedSearchParams);
  const subcategories = extractSubcategories(category);
  const filterSections: CatalogFilterSection[] =
    subcategories.length > 0
      ? [
          {
            id: 'subcategory',
            title: 'Subcategoria',
            paramKey: 'sub',
            options: subcategories.map((subcategory) => ({
              value: String(subcategory.id),
              label: subcategory.name,
            })),
            allLabel: 'Todas',
          },
        ]
      : [];
  const validSubcategoryId = subcategories.some(
    (subcategory) => subcategory.id === parsedFilters.subCategoryId,
  )
    ? parsedFilters.subCategoryId
    : undefined;

  const productsResponse = await getProducts({
    ...parsedFilters,
    categoryId: category.id,
    subCategoryId: validSubcategoryId,
    pageSize: parsedFilters.pageSize || 24,
  });

  const products = productsResponse.data;
  const totalProducts = productsResponse.meta.pagination.total;
  const currentPage = productsResponse.meta.pagination.page;
  const totalPages = productsResponse.meta.pagination.pageCount;
  const sortParam = getStringParam(resolvedSearchParams, 'sort') || '';
  const currentSort: ProductSortParam = isProductSortParam(sortParam)
    ? sortParam
    : '';

  return (
    <div className={styles.page}>
      <Header />
      <main className={styles.main}>
        <section className={`${styles.hero} main-grid`}>
          <p className={styles.breadcrumb}>Catalogo / {categoryName}</p>
          <div className={styles.heroContent}>
            <h1 className={styles.title}>{categoryName}</h1>
            <p className={styles.subtitle}>
              {totalProducts} {totalProducts === 1 ? 'produto' : 'produtos'}
            </p>
          </div>
          <CategoryFilters currentSort={currentSort} />
        </section>

        <section className={`${styles.productsSection} main-grid`}>
          <div
            className={`${styles.catalogLayout} ${filterSections.length > 0 ? styles.withSidebar : styles.withoutSidebar}`}
          >
            {filterSections.length > 0 && (
              <aside className={styles.sidebar}>
                <CatalogFilters
                  sections={filterSections}
                  mobileButtonLabel="Filtros"
                  drawerTitle="Filtros"
                />
              </aside>
            )}

            <div className={styles.productsContent}>
              {products.length > 0 ? (
                <>
                  <div className={styles.grid}>
                    {products.map((product) => (
                      <ProductCard key={product.documentId} {...product} />
                    ))}
                  </div>
                  <Pagination currentPage={currentPage} totalPages={totalPages} />
                </>
              ) : (
                <div className={styles.emptyState}>
                  <h2>Nenhum produto encontrado</h2>
                  <p>
                    Tente ajustar os filtros para ver outras opcoes.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
