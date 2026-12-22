import type { Money } from './money';
import type { PaymentEventType } from './payment-transitions';

export type NoticeSignal = 'paid' | 'closed' | 'refund';

export interface PaymentSnapshot {
  captured: Money;
  refunded: Money;
}

export function reconcilePayment(snapshot: PaymentSnapshot, signal: NoticeSignal): PaymentEventType {
  const { captured, refunded } = snapshot;
  if (refunded.cents > 0 && refunded.cents >= captured.cents) return 'refunded';
  if (refunded.cents > 0) return 'partially_refunded';
  if (captured.cents > 0) return 'paid';
  if (signal === 'closed') return 'expired';
  return 'ignored';
}
