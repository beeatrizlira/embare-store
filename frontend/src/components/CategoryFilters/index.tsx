'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import styles from './styles.module.scss';
import {
  isProductSortParam,
  ProductSortParam,
  PRODUCT_SORT_OPTIONS,
} from '@/utils/productSort';

interface CategoryFiltersProps {
  currentSort: ProductSortParam;
}

export default function CategoryFilters({ currentSort }: CategoryFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function onSortChange(value: string) {
    const sortValue: ProductSortParam = isProductSortParam(value) ? value : '';
    const params = new URLSearchParams(searchParams.toString());

    if (sortValue) {
      params.set('sort', sortValue);
    } else {
      params.delete('sort');
    }

    params.delete('page');
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <div className={styles.filters}>
      <label className={styles.label} htmlFor="category-sort">
        Ordenar por
      </label>
      <select
        id="category-sort"
        className={styles.select}
        value={currentSort}
        onChange={(event) => onSortChange(event.target.value)}
      >
        {PRODUCT_SORT_OPTIONS.map((option) => (
          <option key={option.value || 'default'} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
