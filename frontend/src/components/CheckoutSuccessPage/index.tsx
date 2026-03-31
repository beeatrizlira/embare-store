'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useCartStore } from '@/store/cart';
import styles from './styles.module.scss';

export default function CheckoutSuccessPage() {
  const clearCart = useCartStore((state) => state.clearCart);
  const didClearCart = useRef(false);

  useEffect(() => {
    if (didClearCart.current) return;
    clearCart();
    didClearCart.current = true;
  }, [clearCart]);

  return (
    <section className={`${styles.section} main-grid`}>
      <div className={styles.wrapper}>
        <div className={styles.card}>
          <div className={styles.successBadge} aria-hidden>
            <span />
          </div>

          <p className={styles.eyebrow}>Pedido confirmado</p>
          <h1>Compra concluida com sucesso</h1>
          <p className={styles.description}>
            Recebemos seu pagamento e seu pedido ja entrou em preparacao.
          </p>

          <div className={styles.nextSteps}>
            <p>Enviamos a confirmacao para o seu email.</p>
            <p>Assim que o pedido for despachado, voce recebera o rastreio.</p>
          </div>

          <div className={styles.actions}>
            <Link href="/busca" className={styles.primaryAction}>
              Continuar comprando
            </Link>
            <Link href="/carrinho" className={styles.secondaryAction}>
              Voltar ao carrinho
            </Link>
          </div>

          <p className={styles.supportText}>
            Duvidas? Fale com nossa equipe na{' '}
            <Link href="/contato">central de atendimento</Link>.
          </p>
        </div>
      </div>
    </section>
  );
}
