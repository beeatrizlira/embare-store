import type { ReactNode } from 'react';
import Link from 'next/link';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import styles from './styles.module.scss';

const MENU = [
  { href: '/minha-conta', label: 'Pedidos' },
  { href: '/minha-conta/dados', label: 'Meus dados' },
  { href: '/minha-conta/senha', label: 'Senha' },
  { href: '/minha-conta/excluir', label: 'Excluir conta' },
];

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <Header />
      <main className={`${styles.main} main-grid`}>
        <nav className={styles.menu} aria-label="Minha conta">
          <ul>
            {MENU.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
          </ul>
          <form action="/api/conta/sair" method="post">
            <button type="submit">Sair</button>
          </form>
        </nav>
        <section className={styles.content}>{children}</section>
      </main>
      <Footer />
    </div>
  );
}
