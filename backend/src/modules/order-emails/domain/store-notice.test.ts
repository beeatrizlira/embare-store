import { describe, expect, it } from 'vitest';
import { buildStoreNotice } from './store-notice';
import { orderEmailData } from './testing';

const ADMIN_URL = 'https://api.loja.test/admin/pedidos/12';

describe('MAIL-07: assunto de pedido novo', () => {
  it('usa o número e o total do pedido', () => {
    expect(buildStoreNotice(orderEmailData(), { adminUrl: ADMIN_URL }).subject).toBe(
      'Novo pedido PED-20261228-ABC123 — R$ 1.344,70',
    );
  });
});

describe('MAIL-08: assunto de pedido em revisão', () => {
  it('avisa que o pedido precisa de revisão', () => {
    const notice = buildStoreNotice(orderEmailData({ needsReview: true, reviewReason: 'Sem estoque.' }), {
      adminUrl: ADMIN_URL,
    });

    expect(notice.subject).toBe('Pedido PED-20261228-ABC123 precisa de revisão');
  });
});

describe('MAIL-09: conteúdo do aviso', () => {
  it.each(['html', 'text'] as const)('o %s traz número, cliente, total, pagamento e itens', (part) => {
    const body = buildStoreNotice(orderEmailData({ paymentMethod: 'card' }), { adminUrl: ADMIN_URL })[part];

    expect(body).toContain('PED-20261228-ABC123');
    expect(body).toContain('Cliente: Ana Souza');
    expect(body).toContain('E-mail: ana@cliente.test');
    expect(body).toContain('Total: R$ 1.344,70');
    expect(body).toContain('Forma de pagamento: Cartão de crédito');
    expect(body).toContain('2x Brinco Pérola — Dourado');
    expect(body).toContain('1x Colar Fino');
  });
});

describe('MAIL-10 e MAIL-25: motivo da revisão', () => {
  it.each(['html', 'text'] as const)('o %s mostra o motivo gravado no pedido', (part) => {
    const body = buildStoreNotice(
      orderEmailData({ needsReview: true, reviewReason: '[2026-12-28T10:00:00.000Z] Pagamento sem estoque.' }),
      { adminUrl: ADMIN_URL },
    )[part];

    expect(body).toContain('Motivo: [2026-12-28T10:00:00.000Z] Pagamento sem estoque.');
  });

  it('sem motivo gravado mostra "Motivo não informado."', () => {
    const { text, html } = buildStoreNotice(orderEmailData({ needsReview: true, reviewReason: '  ' }), {
      adminUrl: ADMIN_URL,
    });

    expect(text).toContain('Motivo não informado.');
    expect(html).toContain('Motivo não informado.');
  });

  it('pedido sem revisão não fala em motivo', () => {
    const { text } = buildStoreNotice(orderEmailData(), { adminUrl: ADMIN_URL });

    expect(text).not.toContain('Motivo');
  });
});

describe('MAIL-11 e MAIL-12: link para o admin', () => {
  it('com adminUrl, tem o link "Abrir no admin"', () => {
    const { html, text } = buildStoreNotice(orderEmailData(), { adminUrl: ADMIN_URL });

    expect(html).toContain(`<a href="${ADMIN_URL}">Abrir no admin</a>`);
    expect(text).toContain(`Abrir no admin: ${ADMIN_URL}`);
  });

  it('sem adminUrl, sai sem o link', () => {
    const { html, text } = buildStoreNotice(orderEmailData(), { adminUrl: null });

    expect(html).not.toContain('Abrir no admin');
    expect(text).not.toContain('Abrir no admin');
  });
});

describe('MAIL-20: texto do pedido escapado no HTML', () => {
  it('escapa nome, e-mail, produto e motivo', () => {
    const { html } = buildStoreNotice(
      orderEmailData({
        customerName: '<b>Ana</b>',
        customerEmail: 'a&b@cliente.test',
        items: [{ productName: '<i>Brinco</i>', variantDescription: null, quantity: 1, lineTotal: 10 }],
        needsReview: true,
        reviewReason: '<script>alert(1)</script>',
      }),
      { adminUrl: null },
    );

    expect(html).toContain('Cliente: &lt;b&gt;Ana&lt;/b&gt;');
    expect(html).toContain('E-mail: a&amp;b@cliente.test');
    expect(html).toContain('1x &lt;i&gt;Brinco&lt;/i&gt;');
    expect(html).toContain('Motivo: &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>');
  });
});
