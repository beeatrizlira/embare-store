import { NonPositiveTotalError } from './errors';
import { Money } from './money';
import type { PaymentMethod } from './payment-method';

export const PIX_DISCOUNT_BASIS_POINTS = 500;

export interface OrderTotals {
  subtotal: Money;
  couponDiscount: Money;
  pixDiscount: Money;
  shipping: Money;
  total: Money;
}

export function calculateOrderTotals(input: {
  lines: Money[];
  couponDiscount: Money;
  shipping: Money;
  method: PaymentMethod;
}): OrderTotals {
  const subtotal = input.lines.reduce((sum, line) => sum.plus(line), Money.zero());
  const couponDiscount = input.couponDiscount.cents > subtotal.cents ? subtotal : input.couponDiscount;
  const productsAfterCoupon = subtotal.minus(couponDiscount);
  const pixDiscount =
    input.method === 'pix' ? productsAfterCoupon.percent(PIX_DISCOUNT_BASIS_POINTS) : Money.zero();
  const total = productsAfterCoupon.minus(pixDiscount).plus(input.shipping);

  if (total.isZero()) throw new NonPositiveTotalError();

  return { subtotal, couponDiscount, pixDiscount, shipping: input.shipping, total };
}

export function discountedLines(lines: Money[], discount: Money): Money[] {
  if (discount.isZero()) return lines;
  const shares = discount.allocate(lines);
  return lines.map((line, index) => line.minus(shares[index]));
}
