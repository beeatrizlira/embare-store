type PriceValue = number | string | null | undefined;

export interface PriceSource {
  price?: PriceValue;
  salePrice?: PriceValue;
}

export interface DisplayPrice {
  current: number | null;
  original: number | null;
}

function toPositivePrice(value: PriceValue): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  const rounded = Math.round((parsed + Number.EPSILON) * 100) / 100;
  return rounded > 0 ? rounded : null;
}

function firstPositive(values: PriceValue[]): number | null {
  for (const value of values) {
    const price = toPositivePrice(value);
    if (price !== null) return price;
  }
  return null;
}

export function resolveDisplayPrice(
  product: PriceSource,
  variant?: PriceSource | null,
): DisplayPrice {
  const current = firstPositive([
    variant?.salePrice,
    variant?.price,
    product.salePrice,
    product.price,
  ]);
  const full = firstPositive([variant?.price, product.price]);

  return {
    current,
    original: current !== null && full !== null && full > current ? full : null,
  };
}

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatCurrency(value: number): string {
  return currency.format(value);
}
