import type { Metadata } from 'next';
import Link from 'next/link';
import Pagination from '@/components/Pagination';
import { strapiServerFetch } from '@/lib/strapi-server';
import { formatOrderDate, orderPath, statusLabel, type OrderList } from '@/services/account/orders';
import { formatCurrency } from '@/utils/price';
import { requireAccount } from './account-session';
import styles from './orders.module.scss';

export const metadata: Metadata = { title: 'Meus pedidos — Embare Pearls' };

interface OrdersPageProps {
  searchParams: Promise<{ pagina?: string | string[] }>;
}

function parsePage(raw: string | string[] | undefined): number {
  const page = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : 1;
  return page >= 1 ? page : 1;
}

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const page = parsePage((await searchParams).pagina);
  const { token } = await requireAccount(page > 1 ? `/minha-conta?pagina=${page}` : '/minha-conta');

  const result = await strapiServerFetch(`/me/pedidos?page=${page}`, { token });
  if (result.status < 200 || result.status >= 300) throw new Error(`pedidos indisponíveis (${result.status})`);
  const { data: orders, meta } = result.data as OrderList;

  return (
    <>
      <h1>Meus pedidos</h1>
      {orders.length === 0 ? (
        <p className={styles.empty}>
          Você ainda não tem pedidos. <Link href="/">Ver produtos</Link>
        </p>
      ) : (
        <ul className={styles.list}>
          {orders.map((order) => (
            <li key={order.orderNumber} className={styles.order}>
              <Link href={orderPath(order.orderNumber)}>Pedido {order.orderNumber}</Link>
              <time dateTime={order.createdAt}>{formatOrderDate(order.createdAt)}</time>
              <span>{statusLabel(order.status)}</span>
              <strong>{formatCurrency(order.total)}</strong>
            </li>
          ))}
        </ul>
      )}
      <Pagination
        currentPage={meta.pagination.page}
        totalPages={meta.pagination.pageCount}
        paramName="pagina"
        label="Paginação dos pedidos"
      />
    </>
  );
}
