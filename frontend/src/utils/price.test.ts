import { describe, expect, it } from 'vitest';
import { formatCurrency, resolveDisplayPrice } from './price';

describe('resolveDisplayPrice', () => {
  it('destaca o preço cheio e não risca nada quando não há promoção', () => {
    expect(resolveDisplayPrice({ price: 100, salePrice: null })).toEqual({ current: 100, original: null });
  });

  it('destaca o preço promocional e risca o preço cheio quando a promoção é menor', () => {
    expect(resolveDisplayPrice({ price: 100, salePrice: 80 })).toEqual({ current: 80, original: 100 });
  });

  it('destaca o preço promocional cobrado e não risca nada quando ele não é menor que o cheio', () => {
    expect(resolveDisplayPrice({ price: 100, salePrice: 120 })).toEqual({ current: 120, original: null });
    expect(resolveDisplayPrice({ price: 100, salePrice: 100 })).toEqual({ current: 100, original: null });
  });

  it('ignora promoção zerada ou inválida', () => {
    expect(resolveDisplayPrice({ price: 100, salePrice: 0 })).toEqual({ current: 100, original: null });
  });

  it('usa o preço da variante antes do preço do produto', () => {
    expect(resolveDisplayPrice({ price: 100, salePrice: 70 }, { price: 150, salePrice: null })).toEqual({
      current: 150,
      original: null,
    });
    expect(resolveDisplayPrice({ price: 100, salePrice: null }, { price: 150, salePrice: 130 })).toEqual({
      current: 130,
      original: 150,
    });
  });

  it('cai para o preço do produto quando a variante não tem preço', () => {
    expect(resolveDisplayPrice({ price: 100, salePrice: 90 }, { price: null, salePrice: null })).toEqual({
      current: 90,
      original: 100,
    });
  });

  it('aceita valores decimais vindos como texto', () => {
    expect(resolveDisplayPrice({ price: '199.90', salePrice: '149.9' })).toEqual({
      current: 149.9,
      original: 199.9,
    });
  });

  it('devolve preço nulo quando não há preço válido', () => {
    expect(resolveDisplayPrice({ price: null, salePrice: null })).toEqual({ current: null, original: null });
  });
});

describe('formatCurrency', () => {
  it('formata em reais', () => {
    expect(formatCurrency(1234.5)).toBe('R$\u00a01.234,50');
    expect(formatCurrency(0)).toBe('R$\u00a00,00');
  });
});
