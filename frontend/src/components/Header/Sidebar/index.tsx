'use client';

import { Icon } from '@iconify/react';
import styles from './styles.module.scss';
import { useState } from 'react';
import Logo from '@/components/Logo';
import Search from '@/components/Search';
import Link from 'next/link';
import { headerData } from '../data';
import { useModalDialog } from '@/hooks/useModalDialog';

export default function Sidebar() {
  const [isOpen, setIsOpen] = useState(false);
  function openSidebar() {
    setIsOpen(true);
  }
  function closeSidebar() {
    setIsOpen(false);
  }
  const dialogRef = useModalDialog<HTMLDivElement>(isOpen, closeSidebar);
  return (
    <section className={styles.sidebar}>
      <button
        onClick={openSidebar}
        type="button"
        aria-label="Abrir menu de navegação"
      >
        <Icon icon="lucide:menu" width={24} height={24} />
      </button>

      {isOpen && (
        <div
          ref={dialogRef}
          className={styles.sidebarContent}
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação"
        >
          <header className={styles.sidebarHeader}>
            <Logo />
            <button
              onClick={closeSidebar}
              type="button"
              aria-label="Fechar menu de navegação"
            >
              <Icon icon="lucide:x" width={32} height={32} />
            </button>
          </header>

          <div className={styles.sidebarSearch}>
            <Search theme="minimal" />
          </div>

          <ul className={styles.sidebarCategories}>
            {headerData.sidebarLinks.map(
              (category: { name: string; href: string }) => (
                <li key={category.name}>
                  <Link href={category.href}>{category.name}</Link>
                </li>
              ),
            )}
          </ul>

          <div className={styles.footerLinks}>
            <ul>
              {headerData.footerLinks.map(
                (link: { name: string; href: string }) => (
                  <li key={link.name}>
                    <Link href={link.href}>{link.name}</Link>
                  </li>
                ),
              )}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
