import CategoriesGrid, {
  CategoriesGridProps,
} from '@/components/CategoriesGrid';
import Header from '@/components/Header';
import Hero, { HeroProps } from '@/components/Hero';

import styles from './styles.module.scss';
import { getPublishedCollections } from '@/services/Strapi/Collection';
import ProductCollectionGrid from '@/components/ProductCollectionGrid';
import InstagramTaggbox from '@/components/InstagramTagbox';
import BenefitsSection from '@/components/Benefits';
import Footer from '@/components/Footer';
import { toCategorySlug } from '@/utils/categorySlug';
import { logStrapiFailure } from '@/utils/serverLog';
import { Collection } from '@/types/Strapi';

const HOME_COLLECTION_SLOTS = 2;

async function loadHomeCollections(): Promise<Collection[]> {
  try {
    return await getPublishedCollections(HOME_COLLECTION_SLOTS);
  } catch (error) {
    logStrapiFailure('home', error);
    return [];
  }
}

export default async function Home() {
  const heroData: HeroProps['items'] = [
    {
      id: '1',

      desktopImage: { src: '/banner-1-desktop.jpeg', alt: 'Hero 1' },
      mobileImage: { src: '/banner-1-mobile.png', alt: 'Hero 1' },
      link: '/hero-1',
    },
    {
      id: '2',
      desktopImage: { src: '/banner-2-desktop.png', alt: 'Hero 1' },
      mobileImage: { src: '/banner-2-mobile.png', alt: 'Hero 1' },
      link: '/hero-2',
    },
  ];

  const CategoriesGridData: CategoriesGridProps['categories'] = [
    {
      id: 1,
      image: {
        src: '/collection-brinco.png',
        alt: 'Alo',
      },
      link: `/categorias/${toCategorySlug('Brincos')}`,
      name: 'Brincos',
    },
    {
      id: 2,
      image: {
        alt: '',
        src: '/collection-anel.png',
      },
      link: `/categorias/${toCategorySlug('Aneis')}`,
      name: 'Anéis',
    },
    {
      id: 3,
      image: {
        alt: '',
        src: '/collection-colar.png',
      },
      link: `/categorias/${toCategorySlug('Colares')}`,
      name: 'Colares',
    },
    {
      id: 4,
      image: {
        alt: '',
        src: '/collection-pulseira.png',
      },
      link: `/categorias/${toCategorySlug('Pulseiras')}`,
      name: 'Pulseiras',
    },
    {
      id: 5,
      image: {
        alt: '',
        src: '/collection-relogio.png',
      },
      link: `/categorias/${toCategorySlug('Relogios')}`,
      name: 'Relógios',
    },
  ];

  const [firstCollection, secondCollection] = await loadHomeCollections();
  return (
    <div>
      <Header />
      <main>
        <Hero items={heroData} />
        <CategoriesGrid categories={CategoriesGridData} />

        {firstCollection && (
          <div className={styles.ProductCollectionGrid}>
            <ProductCollectionGrid collection={firstCollection} />
          </div>
        )}
        <BenefitsSection />
        {secondCollection && (
          <div className={styles.ProductCollectionGrid}>
            <ProductCollectionGrid collection={secondCollection} />
          </div>
        )}

        <InstagramTaggbox />
        <Footer />
      </main>
    </div>
  );
}
