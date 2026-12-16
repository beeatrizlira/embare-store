export type PaymentStatus = 'unpaid' | 'paid' | 'partially_refunded' | 'refunded' | 'failed';

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'canceled'
  | 'payment_failed'
  | 'refunded';

export type PaymentEventType =
  | 'paid'
  | 'pending'
  | 'failed'
  | 'expired'
  | 'refunded'
  | 'partially_refunded'
  | 'ignored';

export interface OrderState {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
}

export interface PaymentTransition {
  from: PaymentStatus[];
  to: Partial<OrderState>;
}

const TRANSITIONS: Partial<Record<PaymentEventType, PaymentTransition>> = {
  paid: { from: ['unpaid', 'failed'], to: { status: 'paid', paymentStatus: 'paid' } },
  failed: { from: ['unpaid'], to: { status: 'payment_failed', paymentStatus: 'failed' } },
  expired: { from: ['unpaid', 'failed'], to: { status: 'canceled' } },
  refunded: { from: ['paid', 'partially_refunded'], to: { status: 'refunded', paymentStatus: 'refunded' } },
  partially_refunded: { from: ['paid'], to: { paymentStatus: 'partially_refunded' } },
};

export function transitionFor(event: PaymentEventType): PaymentTransition | null {
  return TRANSITIONS[event] ?? null;
}
