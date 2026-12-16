const PIX_DISCOUNT_PERCENT = 5;

const toCents = (value: number) => Math.round(value * 100);
const toReais = (cents: number) => cents / 100;

export interface PaymentTotalsPreview {
  pixDiscount: number;
  pixTotal: number;
  cardTotal: number;
}

export function pixPreview(subtotal: number, shipping: number): PaymentTotalsPreview {
  const subtotalCents = toCents(subtotal);
  const shippingCents = toCents(shipping);
  const discountCents = Math.round((subtotalCents * PIX_DISCOUNT_PERCENT) / 100);

  return {
    pixDiscount: toReais(discountCents),
    pixTotal: toReais(subtotalCents - discountCents + shippingCents),
    cardTotal: toReais(subtotalCents + shippingCents),
  };
}
