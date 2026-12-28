import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { strapiServerFetch } from '@/lib/strapi-server';
import {
  formatDeadline,
  formatOrderDate,
  orderPath,
  paymentMethodLabel,
  statusLabel,
  type OrderDetail,
} from '@/services/account/orders';
import { formatCurrency } from '@/utils/price';
import { requireAccount } from '../../account-session';
import styles from '../../orders.module.scss';

export const metadata: Metadata = { title: 'Pedido — Embare Pearls' };

interface OrderDetailPageProps {
  params: Promise<{ numero: string }>;
}

function deliveryText(order: OrderDetail): string | null {
  if (!order.shippingService) return null;
  const carrier = order.shippingCarrier ? ` (${order.shippingCarrier})` : '';
  const deadline = order.shippingDeadline ? ` — ${formatDeadline(order.shippingDeadline)}` : '';
  return `${order.shippingService}${carrier}${deadline}`;
}

export default async function OrderDetailPage({ params }: OrderDetailPageProps) {
  const { numero } = await params;
  const { token } = await requireAccount(orderPath(numero));

  const result = await strapiServerFetch(`/me/pedidos/${encodeURIComponent(numero)}`, { token });
  if (result.status === 404) notFound();
  if (result.status < 200 || result.status >= 300) throw new Error(`pedido indisponível (${result.status})`);
  const order = (result.data as { data: OrderDetail }).data;
  const delivery = deliveryText(order);

  return (
    <>
      <h1>Pedido {order.orderNumber}</h1>
      <div className={styles.detail}>
        <dl className={styles.summary}>
          <dt>Data</dt>
          <dd>{formatOrderDate(order.createdAt)}</dd>
          <dt>Status</dt>
          <dd>{statusLabel(order.status)}</dd>
          {order.paymentMethod ? (
            <>
              <dt>Forma de pagamento</dt>
              <dd>{paymentMethodLabel(order.paymentMethod)}</dd>
            </>
          ) : null}
        </dl>

        <section aria-labelledby="pedido-itens">
          <h2 id="pedido-itens">Itens</h2>
          <ul className={styles.items} aria-labelledby="pedido-itens">
            {order.items.map((item, index) => (
              <li key={index}>
                <span>
                  {item.productName}
                  {item.variantDescription ? <small> — {item.variantDescription}</small> : null}
                  <br />
                  <small>Quantidade: {item.quantity}</small>
                </span>
                <strong>{formatCurrency(item.lineTotal)}</strong>
              </li>
            ))}
          </ul>
        </section>

        <dl className={styles.summary}>
          <dt>Subtotal</dt>
          <dd>{formatCurrency(order.subtotal)}</dd>
          {order.couponDiscount > 0 ? (
            <>
              <dt>{order.couponCode ? `Desconto do cupom ${order.couponCode}` : 'Desconto do cupom'}</dt>
              <dd>- {formatCurrency(order.couponDiscount)}</dd>
            </>
          ) : null}
          {order.pixDiscount > 0 ? (
            <>
              <dt>Desconto Pix</dt>
              <dd>- {formatCurrency(order.pixDiscount)}</dd>
            </>
          ) : null}
          <dt>Frete</dt>
          <dd>{formatCurrency(order.shippingTotal)}</dd>
          <dt>Total</dt>
          <dd>
            <strong>{formatCurrency(order.total)}</strong>
          </dd>
        </dl>

        <section aria-labelledby="pedido-endereco">
          <h2 id="pedido-endereco">Endereço de entrega</h2>
          {order.addressLines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>

        {delivery || order.trackingCode ? (
          <dl className={styles.summary}>
            {delivery ? (
              <>
                <dt>Entrega</dt>
                <dd>{delivery}</dd>
              </>
            ) : null}
            {order.trackingCode ? (
              <>
                <dt>Código de rastreio</dt>
                <dd>{order.trackingCode}</dd>
              </>
            ) : null}
          </dl>
        ) : null}
      </div>
    </>
  );
}
