'use client';
import { Icon } from '@iconify/react';
import styles from './styles.module.scss';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  FormEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { getStrapiMediaUrl } from '@/utils/strapiMedia';
import Image from 'next/image';
interface SearchProps {
  theme?: 'minimal' | 'default';
}

interface SearchResultItem {
  documentId: string;
  slug?: string;
  name: string;
  price: number | null;
  imageUrl?: string | null;
}

export default function Search({ theme = 'default' }: SearchProps) {
  const themeClass = theme === 'minimal' ? styles.minimal : styles.default;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [inputValue, setInputValue] = useState(
    () => searchParams.get('busca') || '',
  );
  const [isFocused, setIsFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const wrapperRef = useRef<HTMLFormElement>(null);
  const requestAbortRef = useRef<AbortController | null>(null);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
      requestAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    setInputValue(searchParams.get('busca') || '');
  }, [searchParams]);

  useEffect(() => {
    function onPointerDownOutside(event: PointerEvent) {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(event.target as Node)) {
        setIsFocused(false);
      }
    }

    function onEsc(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsFocused(false);
      }
    }

    window.addEventListener('pointerdown', onPointerDownOutside);
    window.addEventListener('keydown', onEsc);

    return () => {
      window.removeEventListener('pointerdown', onPointerDownOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  useEffect(() => {
    const term = inputValue.trim();

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (term.length < 2 || !isFocused) {
      setResults([]);
      setIsLoading(false);
      requestAbortRef.current?.abort();
      return;
    }

    searchTimeoutRef.current = setTimeout(async () => {
      requestAbortRef.current?.abort();
      const controller = new AbortController();
      requestAbortRef.current = controller;
      setIsLoading(true);

      try {
        const response = await fetch(
          `/api/search/products?q=${encodeURIComponent(term)}`,
          {
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          setResults([]);
          return;
        }

        const payload = (await response.json()) as { data?: SearchResultItem[] };
        setResults(Array.isArray(payload.data) ? payload.data : []);
      } catch {
        setResults([]);
      } finally {
        setIsLoading(false);
      }
    }, 300);
  }, [inputValue, isFocused]);

  function buildSearchPageUrl(term: string): string {
    const normalizedTerm = term.trim();
    const params =
      pathname === '/busca'
        ? new URLSearchParams(searchParams.toString())
        : new URLSearchParams();

    if (normalizedTerm) {
      params.set('busca', normalizedTerm);
    } else {
      params.delete('busca');
    }

    params.delete('page');
    params.delete('cat');
    params.delete('sub');

    const query = params.toString();
    return query ? `/busca?${query}` : '/busca';
  }

  function handleInputChange(value: string) {
    setInputValue(value);
    setIsFocused(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextUrl = buildSearchPageUrl(inputValue);
    router.push(nextUrl);
    setIsFocused(false);
  }

  const showDropdown = isFocused && inputValue.trim().length >= 2;

  return (
    <form
      ref={wrapperRef}
      className={`${styles.search} ${themeClass}`}
      onSubmit={handleSubmit}
    >
      <input
        type="text"
        placeholder="Busca por nome ou código"
        value={inputValue}
        onChange={(event) => handleInputChange(event.target.value)}
        onFocus={() => setIsFocused(true)}
        aria-label="Buscar produtos"
      />
      <button
        type="submit"
        className={styles.iconButton}
        aria-label="Buscar"
      >
        <Icon
          icon="iconamoon:search"
          width={24}
          height={24}
          className={styles.icon}
        />
      </button>

      {showDropdown && (
        <div className={styles.dropdown}>
          {isLoading && <p className={styles.feedback}>Buscando...</p>}

          {!isLoading && results.length === 0 && (
            <p className={styles.feedback}>Nenhum resultado encontrado.</p>
          )}

          {!isLoading && results.length > 0 && (
            <ul className={styles.resultsList}>
              {results.map((item) => (
                <li key={`${item.documentId}-${item.slug || ''}`}>
                  <Link
                    href={`/produto/${item.slug || item.documentId}`}
                    className={styles.resultItem}
                    onClick={() => setIsFocused(false)}
                  >
                    <div className={styles.resultThumb}>
                      {item.imageUrl ? (
                        <Image
                          src={getStrapiMediaUrl(item.imageUrl)}
                          alt={item.name}
                          width={52}
                          height={52}
                          unoptimized
                        />
                      ) : (
                        <div className={styles.resultThumbPlaceholder} />
                      )}
                    </div>

                    <div className={styles.resultContent}>
                      <p className={styles.resultName}>{item.name}</p>
                      {item.price !== null && (
                        <p className={styles.resultPrice}>
                          {new Intl.NumberFormat('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          }).format(item.price)}
                        </p>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
