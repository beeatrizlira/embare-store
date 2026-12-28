import type { OrderStatus, PaymentMethod, PaymentStatus } from './types';

export const FALLBACK_ERROR = 'Algo deu errado. Tente de novo.';
export const EMPTY_LIST_MESSAGE = 'Nenhum pedido encontrado.';
export const REVIEW_BADGE = 'Precisa de revisão';
export const MISSING_REVIEW_REASON = 'Motivo não informado.';
export const PAID_CANCEL_HINT =
  'Para cancelar um pedido pago, faça o reembolso no painel do Asaas. O pedido muda para Reembolsado sozinho.';
const EMPTY_VALUE = '—';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: 'Aguardando pagamento',
  paid: 'Pago',
  processing: 'Em preparação',
  shipped: 'Enviado',
  delivered: 'Entregue',
  canceled: 'Cancelado',
  payment_failed: 'Pagamento recusado',
  refunded: 'Reembolsado',
};

export const STATUS_OPTIONS = Object.entries(STATUS_LABELS).map(([value, label]) => ({
  value: value as OrderStatus,
  label,
}));

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Não pago',
  paid: 'Pago',
  partially_refunded: 'Reembolsado em parte',
  refunded: 'Reembolsado',
  failed: 'Recusado',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  card: 'Cartão de crédito',
};

const PAID_STATUSES: OrderStatus[] = ['paid', 'processing', 'shipped', 'delivered'];

export function isPaidStatus(status: OrderStatus): boolean {
  return PAID_STATUSES.includes(status);
}

export function refundHintFor(status: OrderStatus): string | null {
  return isPaidStatus(status) ? PAID_CANCEL_HINT : null;
}

export function customerNameOf(name: string | null): string {
  return name?.trim() || EMPTY_VALUE;
}

const STAMPED_LINE = /^\[([^\]]+)\]\s*(.*)$/;

function formatReviewLine(line: string): string {
  const match = STAMPED_LINE.exec(line);
  if (!match) return line;
  const when = formatDateTime(match[1]);
  return when === EMPTY_VALUE ? line : `${when} · ${match[2]}`;
}

export function reviewReasonOf(reason: string | null): string {
  const text = reason?.trim();
  if (!text) return MISSING_REVIEW_REASON;
  return text
    .split('\n')
    .map((line) => formatReviewLine(line.trim()))
    .join('\n');
}

export function statusLabel(status: string): string {
  return STATUS_LABELS[status as OrderStatus] ?? status;
}

export function paymentStatusLabel(status: string): string {
  return PAYMENT_STATUS_LABELS[status as PaymentStatus] ?? status;
}

export function paymentMethodLabel(method: string | null): string {
  if (!method) return EMPTY_VALUE;
  return PAYMENT_METHOD_LABELS[method as PaymentMethod] ?? method;
}

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatCurrency(value: number): string {
  return currency.format(value).replace(/\s/g, ' ');
}

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatDateTime(iso: string | null): string {
  if (!iso) return EMPTY_VALUE;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return EMPTY_VALUE;
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    dateTime.formatToParts(date).find((candidate) => candidate.type === type)?.value ?? '';
  return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}`;
}

export function formatDeadline(days: number | null): string {
  if (!days) return EMPTY_VALUE;
  return days === 1 ? '1 dia útil' : `${days} dias úteis`;
}

export function errorMessageOf(error: unknown): string {
  const message = (error as { response?: { data?: { error?: { message?: unknown } } } } | null)?.response?.data
    ?.error?.message;
  return typeof message === 'string' && message.trim() ? message : FALLBACK_ERROR;
}
