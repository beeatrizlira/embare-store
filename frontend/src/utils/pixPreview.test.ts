import { describe, expect, it } from 'vitest';
import { pixPreview } from './pixPreview';

describe('pixPreview', () => {
  it('PAY-02: R$ 180 de produtos e R$ 15 de frete dao desconto de R$ 9,00 e total Pix de R$ 186,00', () => {
    expect(pixPreview(180, 15)).toEqual({ pixDiscount: 9, pixTotal: 186, cardTotal: 195 });
  });

  it('nao aplica desconto sobre o frete', () => {
    expect(pixPreview(0, 15)).toEqual({ pixDiscount: 0, pixTotal: 15, cardTotal: 15 });
  });

  it('arredonda o desconto em centavos, meio para cima', () => {
    expect(pixPreview(0.1, 0).pixDiscount).toBe(0.01);
  });
});
