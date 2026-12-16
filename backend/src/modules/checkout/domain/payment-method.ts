import { InvalidPaymentMethodError } from './errors';

export const PAYMENT_METHODS = ['pix', 'card'] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export function parsePaymentMethod(raw: unknown): PaymentMethod {
  const method = PAYMENT_METHODS.find((candidate) => candidate === raw);
  if (!method) throw new InvalidPaymentMethodError();
  return method;
}
