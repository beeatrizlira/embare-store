'use client';

import styles from './styles.module.scss';
import { Icon } from '@iconify/react';
import Link from 'next/link';
import Search from '../Search';
import Sidebar from './Sidebar';
import Logo from '../Logo';
import { categories } from './data';
import { Suspense, useState, useEffect, useRef } from 'react';
import { useCartStore, useCartTotals } from '@/store/cart';
import CartDrawer from '../CartDrawer';

interface HeaderSubcategory {
  id: number;
  name: string;
  href: string;
}

interface HeaderCategory {
  id: number;
  name: string;
  href: string;
  subcategories: HeaderSubcategory[];
}

export default function Header() {
  const hydrated = useCartStore((state) => state.hydrated);
  const openDrawer = useCartStore((state) => state.openDrawer);
  const { totalItems } = useCartTotals();
  const [isFixed, setIsFixed] = useState(false);
  const [menuCategories, setMenuCategories] = useState<HeaderCategory[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      if (headerRef.current) {
        const headerHeight = headerRef.current.offsetHeight;
        setIsFixed(window.scrollY > headerHeight);
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadCategories() {
      try {
        const response = await fetch('/api/navigation/categories', {
          cache: 'no-store',
        });
        const payload = (await response.json()) as { data?: HeaderCategory[] };
        if (!isMounted) return;
        setMenuCategories(Array.isArray(payload.data) ? payload.data : []);
      } catch {
        if (!isMounted) return;
        setMenuCategories([]);
      }
    }

    loadCategories();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadSession() {
      try {
        const response = await fetch('/api/conta/sessao', { cache: 'no-store' });
        const payload = (await response.json()) as { logado?: boolean };
        if (isMounted) setLoggedIn(payload.logado === true);
      } catch {
        if (isMounted) setLoggedIn(false);
      }
    }

    loadSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const desktopCategories =
    menuCategories.length > 0
      ? menuCategories
      : categories.map((category, index) => ({
          id: index + 1,
          name: category.name,
          href: category.href,
          subcategories: [],
        }));

  return (
    <header ref={headerRef} className={styles.header}>
      <div className="main-grid">
        <div className={`${styles.top} ${isFixed ? styles.fixed : ''}`}>
          <div className={styles.links}>
            <Link href="/sobre">Sobre nós</Link>
            <Link href="/">Contato</Link>
          </div>
          <Logo />
          <div className={styles.actions}>
            <div className={styles.desktopSearch}>
              <Suspense>
                <Search theme="minimal" />
              </Suspense>
            </div>
            <div className={styles.buttons}>
              <button
                type="button"
                className={styles.cartButton}
                aria-label="Abrir sacola"
                onClick={openDrawer}
              >
                <Icon
                  icon="flowbite:shopping-bag-outline"
                  width={24}
                  height={24}
                />
                {hydrated && totalItems > 0 && (
                  <span className={styles.cartCount}>{totalItems}</span>
                )}
              </button>
              <Link
                href={loggedIn ? '/minha-conta' : '/entrar'}
                className={styles.user}
                aria-label={loggedIn ? 'Minha conta' : 'Entrar'}
              >
                <Icon icon="lucide:circle-user-round" width={24} height={24} />
              </Link>
              <Sidebar />
            </div>
          </div>
        </div>
        <div className={styles.bottom}>
          <div
            className={styles.navigationWrapper}
            onMouseLeave={() => setActiveCategoryId(null)}
          >
            <div className={styles.categories}>
              <Link href="/busca" className={styles.allProductsLink}>
                Todos os produtos
              </Link>

              {desktopCategories.map((category) => {
                const hasSubmenu = category.subcategories.length > 0;
                const isActive = activeCategoryId === category.id;
                const submenuId = `header-submenu-${category.id}`;

                return (
                  <div
                    key={category.id}
                    className={`${styles.categoryItem} ${
                      isActive ? styles.categoryItemActive : ''
                    }`}
                    onMouseEnter={() => setActiveCategoryId(category.id)}
                    onKeyDown={(event) => {
                      if (event.key !== 'Escape' || !isActive) return;
                      setActiveCategoryId(null);
                      event.currentTarget
                        .querySelector<HTMLButtonElement>('[aria-controls]')
                        ?.focus();
                    }}
                    onBlur={(event) => {
                      if (event.currentTarget.contains(event.relatedTarget)) return;
                      setActiveCategoryId((current) =>
                        current === category.id ? null : current,
                      );
                    }}
                  >
                    <Link href={category.href} className={styles.categoryLink}>
                      {category.name}
                    </Link>

                    {hasSubmenu && (
                      <>
                        <button
                          type="button"
                          className={styles.submenuToggle}
                          aria-label={`Subcategorias de ${category.name}`}
                          aria-expanded={isActive}
                          aria-controls={submenuId}
                          onClick={() =>
                            setActiveCategoryId(isActive ? null : category.id)
                          }
                        >
                          <Icon icon="lucide:chevron-down" width={14} height={14} />
                        </button>

                        <div id={submenuId} className={styles.dropdown} hidden={!isActive}>
                          <div className={styles.dropdownContent}>
                            <div className={styles.dropdownLinks}>
                              {category.subcategories.map((subcategory) => (
                                <Link key={subcategory.id} href={subcategory.href}>
                                  {subcategory.name}
                                </Link>
                              ))}
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className={styles.mobileSearch}>
          <Suspense>
            <Search theme="minimal" />
          </Suspense>
        </div>
      </div>
      <CartDrawer />
    </header>
  );
}
