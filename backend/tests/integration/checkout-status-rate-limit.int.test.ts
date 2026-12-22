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

describe('ASA-24 e ASA-43: limite de consultas de status por IP', () => {
  it('responde 429 na 61a consulta do minuto com o mesmo token e continua bloqueando outro token do mesmo IP', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    const checkout = await post('/checkout/session', {
      customerEmail: RECIPIENT.email,
      items: [{ productId: product.publishedId, quantity: 1 }],
      recipient_address: RECIPIENT,
      shipping_service_id: DEFAULT_QUOTE.id,
      paymentMethod: 'card',
    });
    const { publicToken } = await orderById(app, checkout.body.data.orderId);

    const statuses: number[] = [];
    for (let i = 1; i <= 61; i += 1) {
      statuses.push((await get(`/checkout/status/${publicToken}`)).status);
    }
    const otherToken = await get('/checkout/status/Zz9_-xYz0123456789_-AB');

    expect(statuses.slice(0, 60).every((status) => status === 200)).toBe(true);
    expect(statuses[60]).toBe(429);
    expect(otherToken.status).toBe(429);
  });
});
