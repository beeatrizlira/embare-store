'use client';

import React, { useCallback, useEffect, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { EmblaCarouselType } from 'embla-carousel';
import Image from 'next/image';
import Link from 'next/link';

import styles from './styles.module.scss';

export interface CategoriesGridProps {
  categories: {
    id: string | number;
    name: string;
    image: {
      src: string;
      alt: string;
    };
    link: string;
  }[];
}

export default function CategoriesGrid({
  categories,
}: CategoriesGridProps) {
  const [canScroll, setCanScroll] = useState(false);

  const [emblaRef, emblaApi] = useEmblaCarousel({
    loop: true,
    align: 'start',
    dragFree: true,
    containScroll: 'trimSnaps',


  });

  const scrollPrev = useCallback(() => {
    emblaApi?.scrollPrev();
  }, [emblaApi]);

  const scrollNext = useCallback(() => {
    emblaApi?.scrollNext();
  }, [emblaApi]);

  const updateScrollState = useCallback((api: EmblaCarouselType) => {
    if (!api) return;

    const shouldScroll = api.scrollSnapList().length > 1;
    setCanScroll(shouldScroll);
  }, []);

  useEffect(() => {
    if (!emblaApi) return;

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
    <section className={styles.categoriesGridContainer}>
      <h1 className={styles.categoriesGridContainerTitle}>
        Escolha por categoria
      </h1>

      <div className={styles.carouselWrapper}>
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
            {categories.map((item) => (
              <div key={item.id} className={styles.emblaSlide}>
                <Link href={item.link} className={styles.slideContent}>
                  <div className={styles.imageContainer}>
                    <Image
                      src={item.image.src}
                      alt={item.image.alt}
                      width={300}
                      height={300}

                      className={styles.imageFile}
                      draggable={false}
                    />
                  </div>

                  <h2 className={styles.itemTitle}>{item.name}</h2>
                </Link>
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
    </section>
  );
}
