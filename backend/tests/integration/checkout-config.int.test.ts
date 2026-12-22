import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Core } from '@strapi/strapi';
import { asaas } from './setup/asaas';
import { startStrapi, stopStrapi } from './setup/strapi';
import { DEFAULT_QUOTE } from './support/melhor-envio-stub';
import { RECIPIENT, createProduct } from './support/fixtures';
import { post } from './support/http';

let app: Core.Strapi;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

const checkoutBody = (productId: number) => ({
  customerEmail: RECIPIENT.email,
  items: [{ productId, quantity: 1 }],
  recipient_address: RECIPIENT,
  shipping_service_id: DEFAULT_QUOTE.id,
  paymentMethod: 'pix',
});

describe('ASA-39 e ASA-40: configuracao do Asaas ausente ou invalida', () => {
  const saved = { ...process.env };

  afterEach(() => {
    for (const name of ['ASAAS_API_KEY', 'ASAAS_ENVIRONMENT', 'ASAAS_WEBHOOK_TOKEN', 'STORE_PUBLIC_URL']) {
      process.env[name] = saved[name];
    }
    vi.restoreAllMocks();
  });

  it.each([
    ['ASAAS_API_KEY', undefined],
    ['ASAAS_ENVIRONMENT', undefined],
    ['ASAAS_ENVIRONMENT', 'staging'],
    ['ASAAS_WEBHOOK_TOKEN', undefined],
    ['ASAAS_WEBHOOK_TOKEN', 'a'.repeat(31)],
    ['STORE_PUBLIC_URL', undefined],
    ['STORE_PUBLIC_URL', 'http://localhost:3000'],
  ])('%s = %s responde 500 e registra o nome da variavel', async (name, value) => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
    const logError = vi.spyOn(app.log, 'error');

    const response = await post('/checkout/session', checkoutBody(product.publishedId));

    expect(response.status).toBe(500);
    expect(response.body.error.message).toBe('Pagamento indisponível no momento.');
    expect(logError.mock.calls.map((call) => String(call[0])).some((message) => message.includes(name))).toBe(true);
    expect(asaas.checkouts).toHaveLength(0);
  });
});
