'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import styles from './styles.module.scss';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  paramName?: string;
  label?: string;
}

function getVisiblePages(currentPage: number, totalPages: number): number[] {
  const pages = new Set<number>([1, totalPages, currentPage]);

  if (currentPage - 1 > 1) pages.add(currentPage - 1);
  if (currentPage + 1 < totalPages) pages.add(currentPage + 1);

  return [...pages].sort((a, b) => a - b);
}

export default function Pagination({
  currentPage,
  totalPages,
  paramName = 'page',
  label = 'Paginacao de produtos',
}: PaginationProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (totalPages <= 1) return null;

  const visiblePages = getVisiblePages(currentPage, totalPages);

  function navigateToPage(page: number) {
    const params = new URLSearchParams(searchParams.toString());

    if (page <= 1) {
      params.delete(paramName);
    } else {
      params.set(paramName, String(page));
    }

    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: true });
  }

  return (
    <nav className={styles.pagination} aria-label={label}>
      <button
        type="button"
        className={styles.navButton}
        disabled={currentPage <= 1}
        onClick={() => navigateToPage(currentPage - 1)}
      >
        Anterior
      </button>

      <div className={styles.pages}>
        {visiblePages.map((page, index) => {
          const prevPage = visiblePages[index - 1];
          const hasGap = prevPage && page - prevPage > 1;

          return (
            <span key={`page-slot-${page}`} className={styles.pageSlot}>
              {hasGap && <span className={styles.ellipsis}>...</span>}
              <button
                type="button"
                className={`${styles.pageButton} ${page === currentPage ? styles.active : ''}`}
                onClick={() => navigateToPage(page)}
                aria-current={page === currentPage ? 'page' : undefined}
              >
                {page}
              </button>
            </span>
          );
        })}
      </div>

      <button
        type="button"
        className={styles.navButton}
        disabled={currentPage >= totalPages}
        onClick={() => navigateToPage(currentPage + 1)}
      >
        Próxima
      </button>
    </nav>
  );
}
