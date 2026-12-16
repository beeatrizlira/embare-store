import { describe, expect, it } from 'vitest';
import { Money } from './money';

const cents = (list: Money[]) => list.map((money) => money.cents);

describe('Money', () => {
  describe('criacao', () => {
    it('aceita centavos inteiros', () => {
      expect(Money.fromCents(1999).cents).toBe(1999);
    });

    it('rejeita centavos nao inteiros', () => {
      expect(() => Money.fromCents(10.5)).toThrow(RangeError);
    });

    it('rejeita valores negativos', () => {
      expect(() => Money.fromCents(-1)).toThrow(RangeError);
      expect(() => Money.fromReais(-0.01)).toThrow(RangeError);
    });

    it('converte reais para centavos sem erro de ponto flutuante', () => {
      expect(Money.fromReais(19.99).cents).toBe(1999);
      expect(Money.fromReais(0.1 + 0.2).cents).toBe(30);
    });

    it('converte centavos para reais', () => {
      expect(Money.fromCents(18600).toReais()).toBe(186);
      expect(Money.fromCents(1999).toReais()).toBe(19.99);
    });

    it('indica valor zero', () => {
      expect(Money.zero().isZero()).toBe(true);
      expect(Money.fromCents(1).isZero()).toBe(false);
    });
  });

  describe('aritmetica', () => {
    it('soma valores', () => {
      expect(Money.fromCents(18000).plus(Money.fromCents(1500)).cents).toBe(19500);
    });

    it('subtrai valores', () => {
      expect(Money.fromCents(20000).minus(Money.fromCents(2000)).cents).toBe(18000);
    });

    it('satura a subtracao em zero', () => {
      expect(Money.fromCents(500).minus(Money.fromCents(800)).cents).toBe(0);
    });
  });

  describe('percentual em pontos-base', () => {
    it('calcula 5% de R$ 180,00 como R$ 9,00', () => {
      expect(Money.fromReais(180).percent(500).cents).toBe(900);
    });

    it('arredonda meio centavo para cima: 5% de R$ 0,10 = R$ 0,01', () => {
      expect(Money.fromReais(0.1).percent(500).cents).toBe(1);
    });

    it('arredonda abaixo de meio centavo para baixo: 5% de R$ 0,09 = R$ 0,00', () => {
      expect(Money.fromReais(0.09).percent(500).cents).toBe(0);
    });
  });

  describe('rateio', () => {
    it('rateia R$ 10,00 em tres partes iguais somando exatamente R$ 10,00', () => {
      const shares = Money.fromReais(10).allocate([Money.fromReais(1), Money.fromReais(1), Money.fromReais(1)]);

      expect(cents(shares)).toEqual([334, 333, 333]);
      expect(shares.reduce((sum, share) => sum + share.cents, 0)).toBe(1000);
    });

    it('rateia proporcionalmente ao peso de cada parte', () => {
      const shares = Money.fromReais(9).allocate([Money.fromReais(100), Money.fromReais(50)]);

      expect(cents(shares)).toEqual([600, 300]);
    });

    it('distribui a sobra para as maiores fracoes', () => {
      const shares = Money.fromCents(10).allocate([Money.fromCents(1), Money.fromCents(2)]);

      expect(cents(shares)).toEqual([3, 7]);
    });

    it('rateia zero como zeros', () => {
      const shares = Money.zero().allocate([Money.fromCents(500), Money.fromCents(300)]);

      expect(cents(shares)).toEqual([0, 0]);
    });

    it('rejeita rateio sobre partes que somam zero', () => {
      expect(() => Money.fromCents(100).allocate([Money.zero(), Money.zero()])).toThrow(RangeError);
    });
  });
});
