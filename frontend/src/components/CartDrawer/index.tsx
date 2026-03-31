'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect } from 'react';
import { Icon } from '@iconify/react';
import styles from './styles.module.scss';
import { getStrapiMediaUrl } from '@/utils/strapiMedia';
import { useCartStore, useCartTotals } from '@/store/cart';
import { formatVariantLabel } from '@/utils/variantLabel';

function toCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export default function CartDrawer() {
  const drawerOpen = useCartStore((state) => state.drawerOpen);
  const hydrated = useCartStore((state) => state.hydrated);
  const items = useCartStore((state) => state.items);
  const closeDrawer = useCartStore((state) => state.closeDrawer);
  const removeItem = useCartStore((state) => state.removeItem);
  const increaseItemQuantity = useCartStore((state) => state.increaseItemQuantity);
  const decreaseItemQuantity = useCartStore((state) => state.decreaseItemQuantity);
  const { subtotal } = useCartTotals();

  useEffect(() => {
    if (!drawerOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onEsc(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        closeDrawer();
      }
    }

    window.addEventListener('keydown', onEsc);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onEsc);
    };
  }, [closeDrawer, drawerOpen]);

  if (!drawerOpen) return null;

  return (
    <div className={styles.root} aria-live="polite">
      <button
        type="button"
        className={styles.backdrop}
        aria-label="Fechar carrinho"
        onClick={closeDrawer}
      />

      <aside className={styles.drawer} aria-label="Sacola">
        <header className={styles.header}>
          <button
            type="button"
            className={styles.close}
            aria-label="Fechar sacola"
            onClick={closeDrawer}
          >
            <Icon icon="lucide:x" width={26} height={26} />
          </button>

          <h2>Sacola</h2>
        </header>

        <div className={styles.content}>
          {!hydrated ? (
            <p className={styles.feedback}>Carregando...</p>
          ) : items.length === 0 ? (
            <p className={styles.feedback}>Sua sacola esta vazia.</p>
          ) : (
            <ul className={styles.items}>
              {items.map((item) => {
                const lineTotal = item.unitPrice * item.quantity;
                const variantLabel = formatVariantLabel(
                  item.selectedColor,
                  item.selectedSize,
                );

                return (
                  <li key={item.key} className={styles.item}>
                    <div className={styles.itemTop}>
                      <div className={styles.thumb}>
                        {item.imageUrl ? (
                          <Image
                            src={getStrapiMediaUrl(item.imageUrl)}
                            alt={item.name}
                            width={120}
                            height={120}
                            unoptimized
                          />
                        ) : (
                          <div className={styles.thumbPlaceholder} />
                        )}
                      </div>

                      <div className={styles.itemInfo}>
                        <p className={styles.itemName}>{item.name}</p>
                        {variantLabel && (
                          <p className={styles.variant}>{variantLabel}</p>
                        )}
                      </div>

                      <button
                        type="button"
                        className={styles.remove}
                        aria-label="Remover item"
                        onClick={() => removeItem(item.key)}
                      >
                        <Icon icon="lucide:x" width={20} height={20} />
                      </button>
                    </div>

                    <div className={styles.itemBottom}>
                      <div className={styles.quantity}>
                        <button
                          type="button"
                          aria-label="Diminuir quantidade"
                          onClick={() => decreaseItemQuantity(item.key)}
                        >
                          <Icon icon="lucide:minus" width={20} height={20} />
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          aria-label="Aumentar quantidade"
                          onClick={() => increaseItemQuantity(item.key)}
                        >
                          <Icon icon="lucide:plus" width={20} height={20} />
                        </button>
                      </div>

                      <strong>{toCurrency(lineTotal)}</strong>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className={styles.footer}>
          <p>
            <span>Subtotal</span>
            <strong>{toCurrency(subtotal)}</strong>
          </p>
          <p className={styles.total}>
            <span>Total</span>
            <strong>{toCurrency(subtotal)}</strong>
          </p>

          <Link href="/carrinho" className={styles.checkout} onClick={closeDrawer}>
            Finalizar compra
          </Link>

          <button type="button" className={styles.continue} onClick={closeDrawer}>
            Continuar comprando
          </button>
        </footer>
      </aside>
    </div>
  );
}
