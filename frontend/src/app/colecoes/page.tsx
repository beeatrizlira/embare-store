import type { Metadata } from 'next';
import Link from 'next/link';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import { getPublishedCollections } from '@/services/Strapi/Collection';
import { Collection } from '@/types/Strapi';
import { logStrapiFailure } from '@/utils/serverLog';
import styles from './styles.module.scss';

export const metadata: Metadata = { title: 'Coleções — Embare Pearls' };

const MAX_COLLECTIONS = 10;

async function loadCollections(): Promise<Collection[] | 'unavailable'> {
  try {
    return await getPublishedCollections(MAX_COLLECTIONS);
  } catch (error) {
    logStrapiFailure('colecoes', error);
    return 'unavailable';
  }
}

const productCount = (total: number) => `${total} ${total === 1 ? 'produto' : 'produtos'}`;

export default async function CollectionsPage() {
  const collections = await loadCollections();

  return (
    <div className={styles.page}>
      <Header />
      <main className={styles.main}>
        <section className={`${styles.hero} main-grid`}>
          <h1 className={styles.title}>Coleções</h1>
        </section>

        <section className={`${styles.listSection} main-grid`}>
          {collections === 'unavailable' ? (
            <p className={styles.notice}>
              Não foi possível carregar as coleções agora. Tente novamente em alguns instantes.
            </p>
          ) : collections.length === 0 ? (
            <div className={styles.notice}>
              <p>Nenhuma coleção disponível no momento.</p>
              <Link href="/busca">Ver todos os produtos</Link>
            </div>
          ) : (
            <ul className={styles.list}>
              {collections.map((collection) => (
                <li key={collection.slug}>
                  <Link href={`/colecoes/${collection.slug}`} className={styles.card}>
                    <span className={styles.cardTitle}>{collection.title}</span>
                    <span className={styles.cardCount}>{productCount(collection.products.length)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
