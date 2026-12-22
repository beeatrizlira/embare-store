import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import { DEFAULT_QUOTE } from './support/melhor-envio-stub';
import { RECIPIENT, createProduct, orderById } from './support/fixtures';
import { get, post } from './support/http';

let app: Core.Strapi;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

describe('ASA-21 e ASA-23: consulta de status pelo token publico', () => {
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
    const { publicToken } = await orderById(app, checkout.body.data.orderId);

    const response = await get(`/checkout/status/${publicToken}`);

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

describe('ASA-22: token invalido ou desconhecido', () => {
  it.each([
    ['fora do formato', 'pedido-123'],
    ['inventado no formato certo', 'Zz9_-xYz0123456789_-AB'],
    ['id de sessao do Stripe', 'cs_test_a1B2c3d4e5f6g7'],
    ['id longo de sessao do Stripe', 'cs_test_a1B2c3d4e5f6g7h8i9j0k1l2m3n4o5p6'],
  ])('responde 404 para token %s', async (_case, token) => {
    const response = await get(`/checkout/status/${token}`);

    expect(response.status).toBe(404);
    expect(response.body.error.message).toBe('Não encontramos este pedido.');
  });
});
