import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { StrapiOrderEmailSource } from '../../src/modules/order-emails/infrastructure/strapi/order-email-source';
import { startStrapi, stopStrapi } from './setup/strapi';
import { RECIPIENT } from './support/fixtures';
import { seedAdminOrder } from './support/orders-admin';

let app: Core.Strapi;
let source: StrapiOrderEmailSource;

beforeAll(async () => {
  app = await startStrapi();
  source = new StrapiOrderEmailSource(app);
});

afterAll(async () => {
  await stopStrapi(app);
});

beforeEach(async () => {
  await app.db.query('api::pedido.pedido').deleteMany({ where: {} });
});

describe('StrapiOrderEmailSource.find', () => {
  it('MAIL-02, MAIL-03 e MAIL-04: monta os dados do e-mail a partir do pedido gravado', async () => {
    const order = await seedAdminOrder(app, {}, [
      { productId: 1, productName: 'Anel Lua', variantDescription: 'Prata / 16', quantity: 2, unitPrice: 100 },
      { productId: 2, productName: 'Colar Sol', quantity: 1, unitPrice: 50 },
    ]);

    const data = await source.find(order.id);

    expect(data).toEqual({
      id: order.id,
      orderNumber: order.orderNumber,
      publicToken: order.publicToken,
      customerName: RECIPIENT.name,
      customerEmail: 'cliente@teste.local',
      paymentMethod: 'pix',
      items: [
        { productName: 'Anel Lua', variantDescription: 'Prata / 16', quantity: 2, lineTotal: 200 },
        { productName: 'Colar Sol', variantDescription: null, quantity: 1, lineTotal: 50 },
      ],
      subtotal: 250,
      couponCode: 'BEMVINDA',
      couponDiscount: 20,
      pixDiscount: 9,
      shippingTotal: 15,
      total: 236,
      shippingService: 'PAC',
      shippingCarrier: 'Correios',
      shippingDeadline: 5,
      addressLines: ['Cliente Teste', 'Rua A, 1 - Apto 45', 'Centro - Sao Paulo/SP', 'CEP 01001-000'],
      needsReview: false,
      reviewReason: null,
    });
  });

  it('MAIL-10: traz o motivo da revisão gravado no pedido', async () => {
    const order = await seedAdminOrder(app, {
      needsReview: true,
      notes: '[2026-12-28T10:00:00.000Z] Pagamento confirmado sem estoque suficiente (Anel Lua).',
    });

    const data = await source.find(order.id);

    expect(data?.needsReview).toBe(true);
    expect(data?.reviewReason).toBe('[2026-12-28T10:00:00.000Z] Pagamento confirmado sem estoque suficiente (Anel Lua).');
  });

  it('MAIL-21: não traz CPF nem telefone, mesmo gravados no endereço', async () => {
    const order = await seedAdminOrder(app);

    const serialized = JSON.stringify(await source.find(order.id));

    expect(serialized).not.toContain(RECIPIENT.cpf);
    expect(serialized).not.toContain(RECIPIENT.phone);
  });

  it('pedido inexistente devolve null', async () => {
    expect(await source.find(999_999)).toBeNull();
  });
});
