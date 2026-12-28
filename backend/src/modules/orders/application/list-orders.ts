import { InvalidOrderInputError } from '../domain/errors';
import { isOrderStatus, type OrderStatus } from '../domain/order-actions';
import type { AdminOrderRepository, OrderListQuery, PaymentMethod } from './ports';

export interface OrderSummary {
  id: number;
  orderNumber: string;
  createdAt: string;
  customerName: string | null;
  customerEmail: string;
  total: number;
  paymentMethod: PaymentMethod | null;
  status: OrderStatus;
  needsReview: boolean;
}

export interface Pagination {
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
}

export interface OrderListResult {
  items: OrderSummary[];
  pagination: Pagination;
}

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const MAX_SEARCH_LENGTH = 100;

function positiveInteger(value: unknown, fallback: number): number {
  if (typeof value !== 'string' && typeof value !== 'number') return fallback;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return fallback;
  const parsed = Number(text);
  return parsed >= 1 ? parsed : fallback;
}

export function parseListQuery(raw: Record<string, unknown>): OrderListQuery {
  let status: OrderStatus | null = null;
  if (raw.status !== undefined && raw.status !== '') {
    if (!isOrderStatus(raw.status)) throw new InvalidOrderInputError('Filtro de status inválido.');
    status = raw.status;
  }

  return {
    status,
    needsReview: raw.needsReview === 'true' || raw.needsReview === true,
    search: typeof raw.q === 'string' ? raw.q.trim().slice(0, MAX_SEARCH_LENGTH) : '',
    page: positiveInteger(raw.page, 1),
    pageSize: Math.min(positiveInteger(raw.pageSize, DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE),
  };
}

export class ListOrders {
  constructor(private readonly deps: { orders: AdminOrderRepository }) {}

  async execute(raw: Record<string, unknown>): Promise<OrderListResult> {
    const query = parseListQuery(raw);
    const { rows, total } = await this.deps.orders.list(query);

    return {
      items: rows.map((row) => ({
        id: row.id,
        orderNumber: row.orderNumber,
        createdAt: row.createdAt,
        customerName: row.customerName || row.recipientName || null,
        customerEmail: row.customerEmail,
        total: row.total,
        paymentMethod: row.paymentMethod,
        status: row.status,
        needsReview: row.needsReview,
      })),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        pageCount: Math.max(Math.ceil(total / query.pageSize), 1),
        total,
      },
    };
  }
}
