'use client';

import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import Image from 'next/image';
import useEmblaCarousel from 'embla-carousel-react';

import styles from './styles.module.scss';

import Link from 'next/link';
import { Icon } from '@iconify/react';

export interface HeroProps {
  items: {
    id: string;
    mobileImage?: {
      src: string;
      alt: string;
    };
    desktopImage: {
      src: string;
      alt: string;
    };
    link: string;
  }[];
  loop?: boolean;
}

type CarouselState = {
  selectedIndex: number;
  canScrollPrev: boolean;
  canScrollNext: boolean;
};

export default function Hero({ items, loop = true }: HeroProps) {
  const carouselId = useId();

  // ⚠️ options fora do render (não recria a cada render)
  const [emblaRef, emblaApi] = useEmblaCarousel({
    loop,
    align: 'start',
  });

  const [state, setState] = useState<CarouselState>({
    selectedIndex: 0,
    canScrollPrev: false,
    canScrollNext: false,
  });

  /**
   * Sincroniza estado do React com o Embla
   * (external system → React)
   */
  const syncFromEmbla = useCallback(() => {
    if (!emblaApi) return;

    const next: CarouselState = {
      selectedIndex: emblaApi.selectedScrollSnap(),
      canScrollPrev: emblaApi.canScrollPrev(),
      canScrollNext: emblaApi.canScrollNext(),
    };

    // 🛑 evita setState desnecessário (previne cascata)
    setState((prev) => {
      if (
        prev.selectedIndex === next.selectedIndex &&
        prev.canScrollPrev === next.canScrollPrev &&
        prev.canScrollNext === next.canScrollNext
      ) {
        return prev;
      }
      return next;
    });
  }, [emblaApi]);

  /**
   * Effect responsável APENAS por:
   * - inicializar estado
   * - assinar eventos do Embla
   */
  useEffect(() => {
    if (!emblaApi) return;

    // aguarda 1 frame para evitar warning em StrictMode
    const raf = requestAnimationFrame(syncFromEmbla);

    emblaApi.on('select', syncFromEmbla);
    emblaApi.on('reInit', syncFromEmbla);

    return () => {
      cancelAnimationFrame(raf);
      emblaApi.off('select', syncFromEmbla);
      emblaApi.off('reInit', syncFromEmbla);
    };
  }, [emblaApi, syncFromEmbla]);

  const scrollPrev = useCallback(() => emblaApi?.scrollPrev(), [emblaApi]);
  const scrollNext = useCallback(() => emblaApi?.scrollNext(), [emblaApi]);
  const scrollTo = useCallback(
    (index: number) => emblaApi?.scrollTo(index),
    [emblaApi],
  );

  const liveLabel = useMemo(() => {
    return `Slide ${state.selectedIndex + 1} de ${items.length}`;
  }, [state.selectedIndex, items.length]);

  return (
    <section className={styles.hero} aria-label="Destaques">
      <div>
        <div
          className={styles.embla}
          role="region"
          aria-roledescription="carousel"
          aria-label="Carrossel de destaques"
          id={carouselId}
        >
          {/* Leitores de tela */}
          <p className={styles.srOnly} aria-live="polite" aria-atomic="true">
            {liveLabel}
          </p>

          <div className={styles.emblaViewport} ref={emblaRef}>
            <ul className={styles.emblaContainer}>
              {items.map((item, index) => (
                <li
                  key={item.id}
                  className={styles.emblaSlide}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`Slide ${index + 1} de ${items.length}`}
                >
                  <div className={styles.heroItem}>
                    <Link href={item.link}>
                      <div className={styles.heroImages}>
                        <div className={styles.heroImageWrap}>
                          <Image
                            src={item.desktopImage.src}
                            alt={item.desktopImage.alt}
                            className={styles.heroImage + ' ' + styles.desktop}
                            width={1360}
                            height={600}
                            data-has-mobile={!!item.mobileImage}
                          />
                          {item.mobileImage && (
                            <Image
                              src={item.mobileImage.src}
                              alt={item.mobileImage.alt}
                              className={styles.heroImage + ' ' + styles.mobile}
                              width={1360}
                              height={600}
                            />
                          )}
                        </div>
                      </div>
                    </Link>
                  </div>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={scrollPrev}
              disabled={!state.canScrollPrev && !loop}
              aria-label="Slide anterior"
              className={styles.arrow + ' ' + styles.left}
            >
              <Icon icon="ep:arrow-left" width={24} height={24} />
            </button>

            <button
              type="button"
              onClick={scrollNext}
              disabled={!state.canScrollNext && !loop}
              aria-label="Próximo slide"
              className={styles.arrow + ' ' + styles.right}
            >
              <Icon icon="ep:arrow-right" width={24} height={24} />
            </button>
          </div>

          <div className={styles.controlsDots} role="tablist">
            {items.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Ir para o slide ${i + 1}`}
                aria-current={i === state.selectedIndex}
                onClick={() => scrollTo(i)}
              />
            ))}
          </div>
        </div>

        {/* Controles */}
      </div>
    </section>
  );
}
