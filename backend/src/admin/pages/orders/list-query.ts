import { STATUS_LABELS } from './format';
import type { OrderStatus } from './types';

export const PAGE_SIZE = 20;

export interface ListFilters {
  status: OrderStatus | null;
  needsReview: boolean;
  q: string;
  page: number;
}

function isStatus(value: string | null): value is OrderStatus {
  return value !== null && Object.prototype.hasOwnProperty.call(STATUS_LABELS, value);
}

export function filtersFromSearch(search: string): ListFilters {
  const params = new URLSearchParams(search);
  const status = params.get('status');
  const page = Number(params.get('page'));
  return {
    status: isStatus(status) ? status : null,
    needsReview: params.get('needsReview') === 'true',
    q: (params.get('q') ?? '').trim(),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function apiQueryOf(filters: ListFilters): string {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.needsReview) params.set('needsReview', 'true');
  if (filters.q) params.set('q', filters.q);
  params.set('page', String(filters.page));
  params.set('pageSize', String(PAGE_SIZE));
  return params.toString();
}

export function searchWith(search: string, change: Partial<Omit<ListFilters, 'page'>>): string {
  const params = new URLSearchParams(search);
  const set = (key: string, value: string | null) => (value ? params.set(key, value) : params.delete(key));
  if ('status' in change) set('status', change.status ?? null);
  if ('needsReview' in change) set('needsReview', change.needsReview ? 'true' : null);
  if ('q' in change) set('q', (change.q ?? '').trim() || null);
  params.delete('page');
  return params.toString();
}
