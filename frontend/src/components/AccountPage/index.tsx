import type { ReactNode } from 'react';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import styles from './styles.module.scss';

interface AccountPageProps {
  title: string;
  children: ReactNode;
}

export default function AccountPage({ title, children }: AccountPageProps) {
  return (
    <div className={styles.page}>
      <Header />
      <main className={`${styles.main} main-grid`}>
        <section className={styles.card}>
          <h1 className={styles.title}>{title}</h1>
          {children}
        </section>
      </main>
      <Footer />
    </div>
  );
}
