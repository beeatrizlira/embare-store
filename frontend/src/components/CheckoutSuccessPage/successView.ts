import type { CheckoutStatusResult } from '@/services/Strapi/Checkout';

export const MAX_WAIT_MS = 60_000;

export type SuccessView = 'confirming' | 'confirmed' | 'not_completed' | 'timeout' | 'not_found';

const CONFIRMED_PAYMENT_STATUSES = ['paid', 'partially_refunded'];

export function deriveSuccessView(result: CheckoutStatusResult | null, elapsedMs: number): SuccessView {
  if (result && !result.found) return 'not_found';

  if (result) {
    const { status, paymentStatus } = result.status;
    if (CONFIRMED_PAYMENT_STATUSES.includes(paymentStatus)) return 'confirmed';
    if (paymentStatus !== 'unpaid' || status !== 'pending_payment') return 'not_completed';
  }

  return elapsedMs >= MAX_WAIT_MS ? 'timeout' : 'confirming';
}
