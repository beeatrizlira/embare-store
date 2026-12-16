import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { melhorEnvio } from './setup/melhor-envio';
import { startStrapi, stopStrapi } from './setup/strapi';
import { stripeFake } from './setup/stripe';
import { DEFAULT_QUOTE } from './support/melhor-envio-stub';
import { RECIPIENT, createCoupon, createProduct, orderById } from './support/fixtures';
import { post } from './support/http';

const ORDER_UID = 'api::pedido.pedido';

let app: Core.Strapi;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

const checkoutBody = (productId: number, overrides: Record<string, unknown> = {}) => ({
  customerEmail: RECIPIENT.email,
  items: [{ productId, quantity: 1 }],
  recipient_address: RECIPIENT,
  shipping_service_id: DEFAULT_QUOTE.id,
  ...overrides,
});

const orderCount = () => app.db.query(ORDER_UID).count();

describe('PAY-04: forma de pagamento invalida', () => {
  it('responde 400 e nao cria pedido', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    const before = await orderCount();

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'boleto' }));

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Escolha a forma de pagamento.');
    expect(await orderCount()).toBe(before);
    expect(stripeFake.sessions).toHaveLength(0);
  });

  it('responde 400 quando a forma de pagamento nao e enviada', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });

    const response = await post('/checkout/session', checkoutBody(product.publishedId));

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Escolha a forma de pagamento.');
  });
});

describe('PAY-06 e PAY-07: checkout com Pix', () => {
  it('cria sessao so com Pix, QR de 1800 s e sessao de 1860 s', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    const startedAt = Math.floor(Date.now() / 1000);

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'pix' }));

    expect(response.status).toBe(200);
    expect(stripeFake.sessions).toHaveLength(1);
    const session = stripeFake.sessions[0];
    expect(session['payment_method_types[0]']).toBe('pix');
    expect(session['payment_method_types[1]']).toBeUndefined();
    expect(session['payment_method_options[pix][expires_after_seconds]']).toBe('1800');
    const expiresAt = Number(session.expires_at);
    expect(expiresAt).toBeGreaterThanOrEqual(startedAt + 1860);
    expect(expiresAt).toBeLessThanOrEqual(Math.floor(Date.now() / 1000) + 1860);
    expect(session['line_items[0][price_data][unit_amount]']).toBe('9500');
    expect(session['line_items[1][price_data][unit_amount]']).toBe('1500');
  });

  it('PAY-08: grava forma de pagamento e desconto Pix no pedido', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'pix' }));

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ paymentMethod: 'pix', pixDiscount: 5, total: 110 });
    const saved = await orderById(app, response.body.data.orderId);
    expect(saved.paymentMethod).toBe('pix');
    expect(Number(saved.pixDiscount)).toBe(5);
    expect(Number(saved.total)).toBe(110);
    expect(saved.stripeCheckoutSessionId).toBe(response.body.data.stripeCheckoutSessionId);
  });
});

describe('PAY-15: checkout com cartao', () => {
  it('cria sessao so com cartao, parcelamento habilitado e sem expiracao customizada', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'card' }));

    expect(response.status).toBe(200);
    const session = stripeFake.sessions[0];
    expect(session['payment_method_types[0]']).toBe('card');
    expect(session['payment_method_types[1]']).toBeUndefined();
    expect(session['payment_method_options[card][installments][enabled]']).toBe('true');
    expect(session.expires_at).toBeUndefined();
    const saved = await orderById(app, response.body.data.orderId);
    expect(saved.paymentMethod).toBe('card');
    expect(Number(saved.pixDiscount)).toBe(0);
    expect(Number(saved.total)).toBe(115);
  });
});

describe('PAY-27: Stripe indisponivel', () => {
  it('responde 500 com mensagem generica e cancela o pedido', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    stripeFake.setFailing(true);
    const before = await orderCount();

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'pix' }));

    expect(response.status).toBe(500);
    expect(response.body.error.message).toBe('Não foi possível iniciar o pagamento agora.');
    expect(await orderCount()).toBe(before + 1);
    const [created] = await app.db.query(ORDER_UID).findMany({ orderBy: { id: 'desc' }, limit: 1 });
    expect(created.status).toBe('canceled');
  });
});

describe('PAY-30: total zerado', () => {
  it('responde 400 quando cupom zera os produtos e o frete e gratis', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    await createCoupon(app, { code: 'ZERA100', discountValue: 100 });
    melhorEnvio.setQuotes([{ ...DEFAULT_QUOTE, price: '0.00' }]);

    const response = await post(
      '/checkout/session',
      checkoutBody(product.publishedId, { paymentMethod: 'card', couponCode: 'ZERA100' }),
    );

    melhorEnvio.reset();
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Total do pedido deve ser maior que zero.');
    expect(stripeFake.sessions).toHaveLength(0);
  });
});
