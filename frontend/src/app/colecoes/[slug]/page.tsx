import Footer from '@/components/Footer';
import Header from '@/components/Header';
import ProductCard from '@/components/ProductCard';
import { getColecaoBySlug } from '@/services/Strapi/Collection';
import { Collection } from '@/types/Strapi';
import { logStrapiFailure } from '@/utils/serverLog';
import { notFound } from 'next/navigation';
import styles from './styles.module.scss';

interface CollectionPageProps {
  params: Promise<{ slug: string }>;
}

async function loadCollection(
  slug: string,
): Promise<Collection | null | 'unavailable'> {
  try {
    return await getColecaoBySlug(slug);
  } catch (error) {
    logStrapiFailure('colecao', error);
    return 'unavailable';
  }
}

export default async function CollectionPage({ params }: CollectionPageProps) {
  const { slug } = await params;
  const collection = await loadCollection(decodeURIComponent(slug));

  if (!collection) {
    notFound();
  }

  return (
    <div className={styles.page}>
      <Header />
      <main className={styles.main}>
        {collection === 'unavailable' ? (
          <section className={`${styles.hero} main-grid`}>
            <h1 className={styles.title}>Coleção indisponível</h1>
            <p className={styles.subtitle}>
              Não foi possível carregar esta coleção agora. Tente novamente em
              alguns instantes.
            </p>
          </section>
        ) : (
          <>
            <section className={`${styles.hero} main-grid`}>
              <p className={styles.breadcrumb}>Coleções / {collection.title}</p>
              <div className={styles.heroContent}>
                <h1 className={styles.title}>{collection.title}</h1>
                <p className={styles.subtitle}>
                  {collection.products.length}{' '}
                  {collection.products.length === 1 ? 'produto' : 'produtos'}
                </p>
              </div>
            </section>

            <section className={`${styles.productsSection} main-grid`}>
              {collection.products.length > 0 ? (
                <div className={styles.grid}>
                  {collection.products.map((product) => (
                    <ProductCard key={product.documentId} {...product} />
                  ))}
                </div>
              ) : (
                <div className={styles.emptyState}>
                  <h2>Nenhum produto nesta coleção</h2>
                  <p>Volte em breve para conferir as novidades.</p>
                </div>
              )}
            </section>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
