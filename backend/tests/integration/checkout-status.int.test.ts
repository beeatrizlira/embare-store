import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import { DEFAULT_QUOTE } from './support/melhor-envio-stub';
import { RECIPIENT, createProduct } from './support/fixtures';
import { get, post } from './support/http';

let app: Core.Strapi;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

describe('PAY-25: consulta de status existente', () => {
  it('responde 200 somente com numero do pedido, status, forma de pagamento e total', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    const checkout = await post('/checkout/session', {
      customerEmail: RECIPIENT.email,
      items: [{ productId: product.publishedId, quantity: 1 }],
      recipient_address: RECIPIENT,
      shipping_service_id: DEFAULT_QUOTE.id,
      paymentMethod: 'pix',
    });
    expect(checkout.status).toBe(200);
    const sessionId = 'cs_test_statusexistente';
    await app.db
      .query('api::pedido.pedido')
      .update({ where: { id: checkout.body.data.orderId }, data: { stripeCheckoutSessionId: sessionId } });

    const response = await get(`/checkout/status/${sessionId}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      orderNumber: checkout.body.data.orderNumber,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentMethod: 'pix',
      total: 110,
    });
  });
});

describe('PAY-23: sessao invalida ou desconhecida', () => {
  it('responde 404 para formato invalido', async () => {
    const response = await get('/checkout/status/pedido-123');

    expect(response.status).toBe(404);
    expect(response.body.error.message).toBe('Não encontramos este pedido.');
  });

  it('responde 404 para sessao que nao corresponde a pedido', async () => {
    const response = await get('/checkout/status/cs_test_naoexiste123');

    expect(response.status).toBe(404);
    expect(response.body.error.message).toBe('Não encontramos este pedido.');
  });
});
