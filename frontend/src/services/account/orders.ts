export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'canceled'
  | 'payment_failed'
  | 'refunded';

export interface OrderSummary {
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  total: number;
}

export interface OrderList {
  data: OrderSummary[];
  meta: { pagination: { page: number; pageSize: number; pageCount: number; total: number } };
}

export interface OrderItem {
  productName: string;
  variantDescription: string | null;
  quantity: number;
  lineTotal: number;
}

export interface OrderDetail extends OrderSummary {
  paymentMethod: 'pix' | 'card' | null;
  items: OrderItem[];
  subtotal: number;
  couponCode: string | null;
  couponDiscount: number;
  pixDiscount: number;
  shippingTotal: number;
  addressLines: string[];
  shippingService: string | null;
  shippingCarrier: string | null;
  shippingDeadline: number | null;
  trackingCode: string | null;
}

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

export function statusLabel(status: string): string {
  return STATUS_LABELS[status as OrderStatus] ?? status;
}

const PAYMENT_METHOD_LABELS = { pix: 'Pix', card: 'Cartão de crédito' } as const;

export function paymentMethodLabel(method: 'pix' | 'card'): string {
  return PAYMENT_METHOD_LABELS[method];
}

export function formatDeadline(days: number): string {
  return days === 1 ? '1 dia útil' : `${days} dias úteis`;
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export function formatOrderDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

export function orderPath(orderNumber: string): string {
  return `/minha-conta/pedidos/${encodeURIComponent(orderNumber)}`;
}
