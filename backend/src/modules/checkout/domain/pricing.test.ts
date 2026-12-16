import { describe, expect, it } from 'vitest';
import { NonPositiveTotalError } from './errors';
import { Money } from './money';
import { calculateOrderTotals, discountedLines } from './pricing';

const reais = Money.fromReais;
const toCents = (totals: ReturnType<typeof calculateOrderTotals>) => ({
  subtotal: totals.subtotal.cents,
  couponDiscount: totals.couponDiscount.cents,
  pixDiscount: totals.pixDiscount.cents,
  shipping: totals.shipping.cents,
  total: totals.total.cents,
});

describe('calculateOrderTotals', () => {
  it('PAY-05: Pix com R$ 200 de produtos, cupom de R$ 20 e frete de R$ 15 da desconto de R$ 9,00 e total de R$ 186,00', () => {
    const totals = calculateOrderTotals({
      lines: [reais(200)],
      couponDiscount: reais(20),
      shipping: reais(15),
      method: 'pix',
    });

    expect(toCents(totals)).toEqual({
      subtotal: 20000,
      couponDiscount: 2000,
      pixDiscount: 900,
      shipping: 1500,
      total: 18600,
    });
  });

  it('PAY-05: arredonda o desconto Pix de meio centavo para cima', () => {
    const totals = calculateOrderTotals({
      lines: [Money.fromCents(10)],
      couponDiscount: Money.fromCents(0),
      shipping: Money.fromCents(0),
      method: 'pix',
    });

    expect(totals.pixDiscount.cents).toBe(1);
    expect(totals.total.cents).toBe(9);
  });

  it('PAY-16: cartao no mesmo carrinho nao tem desconto Pix e totaliza R$ 195,00', () => {
    const totals = calculateOrderTotals({
      lines: [reais(200)],
      couponDiscount: reais(20),
      shipping: reais(15),
      method: 'card',
    });

    expect(totals.pixDiscount.cents).toBe(0);
    expect(totals.total.cents).toBe(19500);
  });

  it('soma todas as linhas no subtotal', () => {
    const totals = calculateOrderTotals({
      lines: [reais(120), reais(80)],
      couponDiscount: Money.zero(),
      shipping: reais(15),
      method: 'pix',
    });

    expect(totals.subtotal.cents).toBe(20000);
    expect(totals.pixDiscount.cents).toBe(1000);
    expect(totals.total.cents).toBe(20500);
  });

  it('PAY-29: cupom que zera os produtos deixa o desconto Pix em zero', () => {
    const totals = calculateOrderTotals({
      lines: [reais(50)],
      couponDiscount: reais(50),
      shipping: reais(15),
      method: 'pix',
    });

    expect(totals.pixDiscount.cents).toBe(0);
    expect(totals.total.cents).toBe(1500);
  });

  it('limita o cupom ao subtotal', () => {
    const totals = calculateOrderTotals({
      lines: [reais(50)],
      couponDiscount: reais(80),
      shipping: reais(15),
      method: 'card',
    });

    expect(totals.couponDiscount.cents).toBe(5000);
    expect(totals.total.cents).toBe(1500);
  });

  it('PAY-30: rejeita total igual a zero', () => {
    expect(() =>
      calculateOrderTotals({
        lines: [reais(50)],
        couponDiscount: reais(50),
        shipping: Money.zero(),
        method: 'card',
      }),
    ).toThrow(NonPositiveTotalError);
  });
});

describe('discountedLines', () => {
  it('rateia cupom e desconto Pix nas linhas e fecha com o total quando somado ao frete', () => {
    const lines = [reais(120), reais(80)];
    const totals = calculateOrderTotals({
      lines,
      couponDiscount: reais(20),
      shipping: reais(15),
      method: 'pix',
    });

    const discounted = discountedLines(lines, totals.couponDiscount.plus(totals.pixDiscount));
    const sum = discounted.reduce((acc, line) => acc + line.cents, 0);

    expect(discounted.map((line) => line.cents)).toEqual([10260, 6840]);
    expect(sum + totals.shipping.cents).toBe(totals.total.cents);
  });

  it('mantem as linhas quando nao ha desconto', () => {
    const discounted = discountedLines([reais(120), reais(80)], Money.zero());

    expect(discounted.map((line) => line.cents)).toEqual([12000, 8000]);
  });
});
