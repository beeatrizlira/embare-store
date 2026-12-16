'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { useCheckoutStatus } from '@/hooks/useCheckoutStatus';
import type { CheckoutStatus } from '@/services/Strapi/Checkout';
import { useCartStore } from '@/store/cart';
import type { SuccessView } from './successView';
import styles from './styles.module.scss';

const CONTENT: Record<SuccessView, { title: string; description: string }> = {
  confirming: {
    title: 'Estamos confirmando seu pagamento',
    description: 'Isso costuma levar poucos segundos. Não feche esta página.',
  },
  confirmed: {
    title: 'Pedido confirmado',
    description: 'Recebemos seu pagamento e seu pedido já entrou em preparação.',
  },
  not_completed: {
    title: 'Pagamento não concluído',
    description: 'Seu carrinho continua salvo. Você pode tentar novamente.',
  },
  timeout: {
    title: 'Pagamento em confirmação',
    description:
      'Ainda não recebemos a confirmação do pagamento. Se você já pagou, aguarde alguns minutos e atualize a página.',
  },
  not_found: {
    title: 'Não encontramos este pedido.',
    description: 'Confira o link recebido ou volte para a loja.',
  },
};

interface StatusCardProps {
  view: SuccessView;
  status: CheckoutStatus | null;
}

function StatusCard({ view, status }: StatusCardProps) {
  const content = CONTENT[view];

  return (
    <div className={styles.card}>
      {view === 'confirmed' ? (
        <div className={styles.successBadge} aria-hidden>
          <span />
        </div>
      ) : null}

      <div role="status" aria-live="polite">
        <h1>{content.title}</h1>
        {status ? <p className={styles.eyebrow}>Pedido {status.orderNumber}</p> : null}
        <p className={styles.description}>{content.description}</p>
      </div>

      <div className={styles.actions}>
        {view === 'not_completed' ? (
          <Link href="/carrinho" className={styles.primaryAction}>
            Voltar ao carrinho
          </Link>
        ) : (
          <Link href="/busca" className={styles.primaryAction}>
            Continuar comprando
          </Link>
        )}
      </div>
    </div>
  );
}

function CheckoutStatusFromUrl() {
  const sessionId = useSearchParams().get('session_id');
  const { view, status } = useCheckoutStatus(sessionId);
  const clearCart = useCartStore((state) => state.clearCart);

  useEffect(() => {
    if (view === 'confirmed') clearCart();
  }, [view, clearCart]);

  return <StatusCard view={view} status={status} />;
}

export default function CheckoutSuccessPage() {
  return (
    <section className={`${styles.section} main-grid`}>
      <div className={styles.wrapper}>
        <Suspense fallback={<StatusCard view="confirming" status={null} />}>
          <CheckoutStatusFromUrl />
        </Suspense>
      </div>
    </section>
  );
}
