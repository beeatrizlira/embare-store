import { describe, expect, it } from 'vitest';
import { escapeHtml, formatMoney, itemLabel, paymentMethodLabel } from './email-format';

describe('MAIL-20: escapeHtml', () => {
  it('troca os caracteres especiais do HTML pelas entidades', () => {
    expect(escapeHtml(`<b>Ana & "Bia"</b> d'Ávila`)).toBe('&lt;b&gt;Ana &amp; &quot;Bia&quot;&lt;/b&gt; d&#39;Ávila');
  });

  it('mantém texto sem caracteres especiais', () => {
    expect(escapeHtml('Brinco Pérola')).toBe('Brinco Pérola');
  });
});

describe('MAIL-27: formatMoney', () => {
  it('usa R$, ponto no milhar, vírgula nos centavos e espaço comum', () => {
    expect(formatMoney(1234.56)).toBe('R$ 1.234,56');
  });

  it('mostra sempre dois centavos', () => {
    expect(formatMoney(89.9)).toBe('R$ 89,90');
    expect(formatMoney(0)).toBe('R$ 0,00');
  });
});

describe('MAIL-24: itemLabel', () => {
  it('junta produto e variante', () => {
    expect(itemLabel('Brinco Pérola', 'Dourado')).toBe('Brinco Pérola — Dourado');
  });

  it('sem variante mostra só o produto, sem separador', () => {
    expect(itemLabel('Brinco Pérola', null)).toBe('Brinco Pérola');
    expect(itemLabel('Brinco Pérola', '  ')).toBe('Brinco Pérola');
  });
});

describe('MAIL-02: paymentMethodLabel', () => {
  it('traduz as formas de pagamento', () => {
    expect(paymentMethodLabel('pix')).toBe('Pix');
    expect(paymentMethodLabel('card')).toBe('Cartão de crédito');
  });
});
