import CatalogFilters, {
  CatalogFilterSection,
} from '@/components/CatalogFilters';
import CategoryFilters from '@/components/CategoryFilters';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import Pagination from '@/components/Pagination';
import ProductCard from '@/components/ProductCard';
import { getCategories } from '@/services/Strapi/Categories';
import { getProducts } from '@/services/Strapi/Product';
import { parseProductFilters } from '@/utils/ProductQuery';
import {
  normalizeCategories,
  SearchCategoryOption,
} from '@/utils/normalizers/category';
import { getStringParam, SearchParams } from '@/utils/queryParams';
import { isProductSortParam, ProductSortParam } from '@/utils/productSort';
import styles from './styles.module.scss';

interface SearchPageProps {
  searchParams: Promise<SearchParams>;
}

function getValidCategoryId(
  categoryId: number | undefined,
  categories: SearchCategoryOption[],
): number | undefined {
  if (!categoryId) return undefined;
  return categories.some((category) => category.id === categoryId)
    ? categoryId
    : undefined;
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const resolvedSearchParams = await searchParams;
  const parsedFilters = parseProductFilters(resolvedSearchParams);
  const categoriesResponse = await getCategories();
  const categories = normalizeCategories(categoriesResponse.data);

  const validCategoryId = getValidCategoryId(parsedFilters.categoryId, categories);
  const selectedCategory = categories.find(
    (category) => category.id === validCategoryId,
  );
  const availableSubcategories = selectedCategory?.subcategories ?? [];
  const validSubcategoryId = availableSubcategories.some(
    (subcategory) => subcategory.id === parsedFilters.subCategoryId,
  )
    ? parsedFilters.subCategoryId
    : undefined;

  const searchTerm = parsedFilters.name;
  const searchAsProductId =
    searchTerm && /^\d+$/.test(searchTerm) ? Number(searchTerm) : undefined;

  const productsResponse = await getProducts({
    ...parsedFilters,
    categoryId: validCategoryId,
    subCategoryId: validSubcategoryId,
    id: parsedFilters.id ?? searchAsProductId,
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

  const filterSections: CatalogFilterSection[] = [
    {
      id: 'category',
      title: 'Categoria',
      paramKey: 'cat',
      allLabel: 'Todas',
      options: categories.map((category) => ({
        value: String(category.id),
        label: category.name,
      })),
    },
  ];

  if (selectedCategory && availableSubcategories.length > 0) {
    filterSections.push({
      id: 'subcategory',
      title: 'Subcategoria',
      paramKey: 'sub',
      allLabel: 'Todas',
      options: availableSubcategories.map((subcategory) => ({
        value: String(subcategory.id),
        label: subcategory.name,
      })),
    });
  }

  return (
    <div className={styles.page}>
      <Header />
      <main className={styles.main}>
        <section className={`${styles.hero} main-grid`}>
          <p className={styles.breadcrumb}>Busca</p>
          <div className={styles.heroContent}>
            <h1 className={styles.title}>
              {searchTerm ? `Resultados para "${searchTerm}"` : 'Todos os produtos'}
            </h1>
            <p className={styles.subtitle}>
              {totalProducts} {totalProducts === 1 ? 'produto' : 'produtos'}
            </p>
          </div>
          <CategoryFilters currentSort={currentSort} />
        </section>

        <section className={`${styles.productsSection} main-grid`}>
          <div className={styles.catalogLayout}>
            <aside className={styles.sidebar}>
              <CatalogFilters
                sections={filterSections}
                mobileButtonLabel="Filtros"
                drawerTitle="Filtros"
                managedParamKeys={['cat', 'sub']}
                autoApplySectionIds={['category']}
              />
            </aside>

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
                  <p>Tente ajustar os filtros ou pesquisar outro termo.</p>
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
