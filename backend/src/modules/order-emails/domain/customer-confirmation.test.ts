import { describe, expect, it } from 'vitest';
import { buildCustomerConfirmation } from './customer-confirmation';
import { orderEmailData } from './testing';

const STATUS_URL = 'https://loja.test/checkout/sucesso?pedido=tokenPublicoDoPedido12';

const build = (overrides = {}) => buildCustomerConfirmation(orderEmailData(overrides), { statusUrl: STATUS_URL });

describe('MAIL-01: assunto da confirmação', () => {
  it('usa o número do pedido e o nome da loja', () => {
    expect(build().subject).toBe('Pedido PED-20261228-ABC123 confirmado — Embare Pearls');
  });
});

describe('MAIL-02: resumo da compra', () => {
  it.each(['html', 'text'] as const)('o %s traz número, itens, valores e forma de pagamento', (part) => {
    const body = build()[part];

    expect(body).toContain('PED-20261228-ABC123');
    expect(body).toContain('2x Brinco Pérola — Dourado');
    expect(body).toContain('R$ 179,80');
    expect(body).toContain('1x Colar Fino');
    expect(body).toContain('R$ 1.149,90');
    expect(body).toContain('Subtotal: R$ 1.329,70');
    expect(body).toContain('Frete: R$ 15,00');
    expect(body).toContain('Total: R$ 1.344,70');
    expect(body).toContain('Forma de pagamento: Pix');
  });

  it('mostra cartão de crédito como forma de pagamento', () => {
    expect(build({ paymentMethod: 'card' }).text).toContain('Forma de pagamento: Cartão de crédito');
  });

  it('sem cupom e sem desconto Pix não mostra essas linhas', () => {
    const { html, text } = build();

    for (const body of [html, text]) {
      expect(body).not.toContain('Cupom');
      expect(body).not.toContain('Desconto Pix');
    }
  });

  it.each(['html', 'text'] as const)('o %s mostra cupom e desconto Pix quando houver', (part) => {
    const body = build({ couponCode: 'BEMVINDA', couponDiscount: 20, pixDiscount: 66.49 })[part];

    expect(body).toContain('Cupom BEMVINDA: − R$ 20,00');
    expect(body).toContain('Desconto Pix: − R$ 66,49');
  });
});

describe('MAIL-03: entrega', () => {
  it.each(['html', 'text'] as const)('o %s traz o endereço em linhas e o serviço com prazo', (part) => {
    const body = build()[part];

    expect(body).toContain('Ana Souza');
    expect(body).toContain('Rua das Flores, 10 - Apto 2');
    expect(body).toContain('Centro - Rio de Janeiro/RJ');
    expect(body).toContain('CEP 20040-002');
    expect(body).toContain('Correios PAC · prazo de 5 dias úteis');
  });

  it('prazo de 1 dia útil fica no singular', () => {
    expect(build({ shippingDeadline: 1 }).text).toContain('Correios PAC · prazo de 1 dia útil');
  });
});

describe('MAIL-04: link para acompanhar o pedido', () => {
  it('o HTML tem o link com o texto "Acompanhar pedido"', () => {
    expect(build().html).toContain(`<a href="${STATUS_URL}">Acompanhar pedido</a>`);
  });

  it('o texto tem o endereço do link', () => {
    expect(build().text).toContain(`Acompanhar pedido: ${STATUS_URL}`);
  });
});

describe('MAIL-20: texto do pedido escapado no HTML', () => {
  it('escapa nome da cliente, endereço, produto, variante e cupom', () => {
    const { html } = build({
      customerName: '<b>Ana</b>',
      addressLines: ['<script>x</script>'],
      items: [{ productName: 'Brinco <i>', variantDescription: '"Ouro"', quantity: 1, lineTotal: 10 }],
      couponCode: 'A&B',
      couponDiscount: 1,
    });

    expect(html).toContain('&lt;b&gt;Ana&lt;/b&gt;');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(html).toContain('Brinco &lt;i&gt; — &quot;Ouro&quot;');
    expect(html).toContain('Cupom A&amp;B');
    expect(html).not.toContain('<b>Ana</b>');
    expect(html).not.toContain('<script>');
  });
});

describe('MAIL-24: item sem variante', () => {
  it('mostra só o nome do produto', () => {
    const { text } = build({
      items: [{ productName: 'Colar Fino', variantDescription: null, quantity: 1, lineTotal: 10 }],
    });

    expect(text).toContain('1x Colar Fino: R$ 10,00');
    expect(text).not.toContain('Colar Fino —');
  });
});
