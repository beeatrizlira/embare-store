'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import styles from './styles.module.scss';
import { getStrapiMediaUrl } from '@/utils/strapiMedia';
import { getCartCheckoutPayload, useCartStore, useCartTotals } from '@/store/cart';
import { createCheckoutSession } from '@/services/Strapi/Checkout';
import { formatVariantLabel } from '@/utils/variantLabel';

function toCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export default function CartPage() {
  const hydrated = useCartStore((state) => state.hydrated);
  const items = useCartStore((state) => state.items);
  const removeItem = useCartStore((state) => state.removeItem);
  const increaseItemQuantity = useCartStore((state) => state.increaseItemQuantity);
  const decreaseItemQuantity = useCartStore((state) => state.decreaseItemQuantity);
  const clearCart = useCartStore((state) => state.clearCart);
  const { subtotal, totalItems } = useCartTotals();
  const [customerEmail, setCustomerEmail] = useState('');
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  async function handleCheckout() {
    const normalizedEmail = customerEmail.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) {
      setCheckoutError('Informe um e-mail valido para continuar.');
      return;
    }

    setCheckoutError('');
    setIsStartingCheckout(true);

    try {
      const payloadItems = getCartCheckoutPayload();
      const session = await createCheckoutSession({
        customerEmail: normalizedEmail,
        items: payloadItems,
      });

      window.location.assign(session.checkoutUrl);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Nao foi possivel iniciar o pagamento agora.';
      setCheckoutError(message);
      setIsStartingCheckout(false);
    }
  }

  if (!hydrated) {
    return (
      <section className={`${styles.section} main-grid`}>
        <p className={styles.loading}>Carregando carrinho...</p>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className={`${styles.section} main-grid`}>
        <div className={styles.emptyState}>
          <h1>Seu carrinho esta vazio</h1>
          <p>Adicione produtos para continuar com sua compra.</p>
          <Link href="/busca" className={styles.ctaLink}>
            Ver produtos
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className={`${styles.section} main-grid`}>
      <header className={styles.header}>
        <h1>Carrinho</h1>
        <button type="button" onClick={clearCart}>
          Limpar carrinho
        </button>
      </header>

      <div className={styles.layout}>
        <div className={styles.items}>
          {items.map((item) => {
            const lineTotal = item.unitPrice * item.quantity;
            const variantLabel = formatVariantLabel(
              item.selectedColor,
              item.selectedSize,
            );

            return (
              <article key={item.key} className={styles.item}>
                <Link href={`/produto/${item.slug || item.documentId}`} className={styles.cover}>
                  {item.imageUrl ? (
                    <Image
                      src={getStrapiMediaUrl(item.imageUrl)}
                      alt={item.name}
                      width={120}
                      height={120}
                      unoptimized
                    />
                  ) : (
                    <div className={styles.coverPlaceholder} />
                  )}
                </Link>

                <div className={styles.itemInfo}>
                  <h2>{item.name}</h2>
                  {variantLabel && <p className={styles.variant}>{variantLabel}</p>}
                  <p className={styles.unitPrice}>{toCurrency(item.unitPrice)}</p>
                </div>

                <div className={styles.controls}>
                  <div className={styles.quantity}>
                    <button
                      type="button"
                      aria-label="Diminuir quantidade"
                      onClick={() => decreaseItemQuantity(item.key)}
                    >
                      -
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      aria-label="Aumentar quantidade"
                      onClick={() => increaseItemQuantity(item.key)}
                    >
                      +
                    </button>
                  </div>

                  <p className={styles.lineTotal}>{toCurrency(lineTotal)}</p>

                  <button
                    type="button"
                    className={styles.remove}
                    onClick={() => removeItem(item.key)}
                  >
                    Remover
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <aside className={styles.summary}>
          <h2>Resumo</h2>
          <p>
            <span>Itens</span>
            <strong>{totalItems}</strong>
          </p>
          <p>
            <span>Subtotal</span>
            <strong>{toCurrency(subtotal)}</strong>
          </p>

          <label className={styles.emailField}>
            <span>E-mail de confirmacao</span>
            <input
              type="email"
              value={customerEmail}
              onChange={(event) => {
                setCustomerEmail(event.target.value);
                if (checkoutError) {
                  setCheckoutError('');
                }
              }}
              placeholder="voce@exemplo.com"
              autoComplete="email"
              inputMode="email"
              aria-invalid={Boolean(checkoutError)}
            />
          </label>

          {checkoutError ? (
            <p className={styles.checkoutError} role="alert">
              {checkoutError}
            </p>
          ) : null}

          <button
            type="button"
            className={styles.checkout}
            onClick={handleCheckout}
            disabled={isStartingCheckout}
          >
            {isStartingCheckout ? 'Redirecionando...' : 'Ir para pagamento seguro'}
          </button>

          <small>
            Voce sera redirecionado para uma pagina segura para concluir o pagamento.
          </small>
        </aside>
      </div>
    </section>
  );
}
