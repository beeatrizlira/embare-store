'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import useEmblaCarousel from 'embla-carousel-react';
import { EmblaCarouselType } from 'embla-carousel';
import { Collection } from '@/types/Strapi';
import ProductCard from '../ProductCard';
import styles from './styles.module.scss';

interface ProductCollectionGridProps {
  collection: Collection;
}

export default function ProductCollectionGrid({
  collection,
}: ProductCollectionGridProps) {
  const [canScroll, setCanScroll] = useState(false);

  // --- MUDANÇA AQUI ---
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: 'start',
    dragFree: true,
    containScroll: 'keepSnaps',
    loop: true,


  });
  // --------------------

  const scrollPrev = useCallback(() => {
    emblaApi?.scrollPrev();
  }, [emblaApi]);

  const scrollNext = useCallback(() => {
    emblaApi?.scrollNext();
  }, [emblaApi]);

  const updateScrollState = useCallback((api: EmblaCarouselType) => {
    if (!api) return;
    // Verifica se é possível scrollar.
    // Com loop: true, isso geralmente é true.
    // Com loop: false (desktop), retorna false se todos couberem.
    const shouldScroll = api.scrollSnapList().length > 1;
    setCanScroll(shouldScroll);
  }, []);

  useEffect(() => {
    if (!emblaApi) return;

    // Timeout garante que o Embla calculou o layout corretamente
    const timeoutId = setTimeout(() => {
      updateScrollState(emblaApi);
    }, 0);

    emblaApi.on('reInit', updateScrollState);
    emblaApi.on('resize', updateScrollState);

    return () => {
      clearTimeout(timeoutId);
      emblaApi.off('reInit', updateScrollState);
      emblaApi.off('resize', updateScrollState);
    };
  }, [emblaApi, updateScrollState]);

  return (
    <section className={`${styles.container}`}>
      <div className={`${styles.wrapper} main-grid`}>
        <div className={styles.coverContainer}>
          <div className={styles.content}>
            <h2 className={styles.title}>{collection.title}</h2>

            <div className={styles.contentWrapper}>
              {/* Adicionei 'hasNavigation' para ajudar no CSS se necessário */}
              <div
                className={`${styles.carouselWrapper} ${canScroll ? styles.hasNavigation : ''
                  }`}
              >
                {canScroll && (
                  <button
                    type="button"
                    className={`${styles.navButton} ${styles.prevButton}`}
                    onClick={scrollPrev}
                    aria-label="Anterior"
                  >
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <polyline points="15 18 9 12 15 6" />
                    </svg>
                  </button>
                )}
                <div className={styles.emblaViewport} ref={emblaRef}>
                  <div
                    className={`${styles.emblaContainer} ${!canScroll ? styles.isStatic : ''
                      }`}
                  >
                    {collection.products.map((product) => (
                      <div
                        key={product.documentId}
                        className={styles.emblaSlide}
                      >
                        <ProductCard {...product} />
                      </div>
                    ))}
                  </div>
                </div>
                {canScroll && (
                  <button
                    type="button"
                    className={`${styles.navButton} ${styles.nextButton}`}
                    onClick={scrollNext}
                    aria-label="Próximo"
                  >
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
            <Link
              href={`/colecoes/${collection.slug}`}
              className={styles.seeCollectionBtn}
            >
              Ver Coleção{' '}
              <span className={styles.srOnly}>{collection.title}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
