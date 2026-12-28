export const ORDER_STATUSES = [
  'pending_payment',
  'paid',
  'processing',
  'shipped',
  'delivered',
  'canceled',
  'payment_failed',
  'refunded',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type PaymentStatus = 'unpaid' | 'paid' | 'partially_refunded' | 'refunded' | 'failed';

export type OrderAction = 'generateLabel' | 'ship' | 'deliver' | 'markReviewed' | 'cancel';

export interface ActionableOrder {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  needsReview: boolean;
  hasLabel: boolean;
}

export interface OrderGuard {
  statuses?: OrderStatus[];
  paymentStatuses?: PaymentStatus[];
  needsReview?: true;
  withoutLabel?: true;
}

export type TrackingCodeResult = { ok: true; code: string } | { ok: false; message: string };

const ACTION_ORDER: OrderAction[] = ['generateLabel', 'ship', 'deliver', 'markReviewed', 'cancel'];

const GUARDS: Record<OrderAction, OrderGuard> = {
  generateLabel: { statuses: ['paid', 'processing'], withoutLabel: true },
  ship: { statuses: ['paid', 'processing'] },
  deliver: { statuses: ['shipped'] },
  markReviewed: { needsReview: true },
  cancel: { statuses: ['pending_payment', 'payment_failed'], paymentStatuses: ['unpaid', 'failed'] },
};

const MAX_TRACKING_CODE_LENGTH = 64;

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value);
}

export function guardFor(action: OrderAction): OrderGuard {
  return GUARDS[action];
}

function satisfies(order: ActionableOrder, guard: OrderGuard): boolean {
  if (guard.statuses && !guard.statuses.includes(order.status)) return false;
  if (guard.paymentStatuses && !guard.paymentStatuses.includes(order.paymentStatus)) return false;
  if (guard.needsReview && !order.needsReview) return false;
  if (guard.withoutLabel && order.hasLabel) return false;
  return true;
}

export function availableActions(order: ActionableOrder): OrderAction[] {
  return ACTION_ORDER.filter((action) => satisfies(order, GUARDS[action]));
}

function cancelRefusal(order: ActionableOrder): string {
  if (order.status === 'canceled') return 'Este pedido já está cancelado.';
  if (order.status === 'refunded') return 'Este pedido já foi reembolsado.';
  return 'Pedido pago não pode ser cancelado por aqui. Para devolver o dinheiro, faça o reembolso no painel do Asaas; o pedido muda para Reembolsado sozinho.';
}

function labelRefusal(order: ActionableOrder): string {
  if (order.status !== 'paid' && order.status !== 'processing') {
    return 'Só dá para gerar etiqueta de pedido pago ou em preparação.';
  }
  return 'Este pedido já tem etiqueta.';
}

export function refusalFor(action: OrderAction, order: ActionableOrder): string | null {
  if (satisfies(order, GUARDS[action])) return null;
  switch (action) {
    case 'ship':
      return 'Só dá para marcar como enviado um pedido pago ou em preparação.';
    case 'deliver':
      return 'Só dá para marcar como entregue um pedido enviado.';
    case 'markReviewed':
      return 'Este pedido não está marcado para revisão.';
    case 'cancel':
      return cancelRefusal(order);
    case 'generateLabel':
      return labelRefusal(order);
  }
}

export function normalizeTrackingCode(raw: unknown): TrackingCodeResult {
  const code = typeof raw === 'string' ? raw.trim() : '';
  if (!code) return { ok: false, message: 'Informe o código de rastreio.' };
  if (code.length > MAX_TRACKING_CODE_LENGTH) {
    return { ok: false, message: `O código de rastreio pode ter no máximo ${MAX_TRACKING_CODE_LENGTH} caracteres.` };
  }
  return { ok: true, code };
}
