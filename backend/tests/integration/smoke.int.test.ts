import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { melhorEnvio } from './setup/melhor-envio';
import { startStrapi, stopStrapi } from './setup/strapi';
import { get, post } from './support/http';
import { createProduct } from './support/fixtures';

let app: Core.Strapi;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

describe('harness de integracao', () => {
  it('sobe o Strapi sem a rota padrao de pedidos', async () => {
    const response = await get('/pedidos');
    expect(response.status).toBe(404);
  });

  it('responde ao frete com o Melhor Envio simulado, sem chamada externa', async () => {
    const product = await createProduct(app, { price: 100, stock: 5 });

    const response = await post('/shipping/calculate', {
      zipcode: '01001000',
      orderItems: [{ productId: product.publishedId, quantity: 1 }],
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([
      { id: 1, name: 'PAC', carrier: 'Correios', price: 15, deadline: 5 },
    ]);
    expect(melhorEnvio.calls.map((call) => call.path)).toEqual(['/api/v2/me/shipment/calculate']);
  });
});
