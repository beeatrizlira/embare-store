import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { asaas } from './setup/asaas';
import { melhorEnvio } from './setup/melhor-envio';
import { startStrapi, stopStrapi } from './setup/strapi';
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

const latestOrder = async () => (await app.db.query(ORDER_UID).findMany({ orderBy: { id: 'desc' }, limit: 1 }))[0];

const itemCents = (index = 0) => asaas.checkouts[index].items.map((item) => Math.round(item.value * 100));

describe('PAY-04: forma de pagamento invalida', () => {
  it('responde 400 e nao cria pedido', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    const before = await orderCount();

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'boleto' }));

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Escolha a forma de pagamento.');
    expect(await orderCount()).toBe(before);
    expect(asaas.checkouts).toHaveLength(0);
  });

  it('responde 400 quando a forma de pagamento nao e enviada', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });

    const response = await post('/checkout/session', checkoutBody(product.publishedId));

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Escolha a forma de pagamento.');
  });
});

describe('ASA-01 e ASA-02: checkout com Pix', () => {
  it('cria no Asaas um checkout so com Pix, avulso, de 30 min, com valor igual ao total do pedido', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'pix' }));

    expect(response.status).toBe(200);
    expect(asaas.checkouts).toHaveLength(1);
    const body = asaas.checkouts[0];
    expect(body.billingTypes).toEqual(['PIX']);
    expect(body.chargeTypes).toEqual(['DETACHED']);
    expect(body.minutesToExpire).toBe(30);
    expect(body.installment).toBeUndefined();
    expect(itemCents()).toEqual([9500, 1500]);
    const saved = await orderById(app, response.body.data.orderId);
    expect(itemCents().reduce((sum, value) => sum + value, 0)).toBe(Math.round(Number(saved.total) * 100));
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
  });
});

describe('ASA-07 e ASA-08: checkout com cartao', () => {
  it('cria no Asaas um checkout so com cartao, a vista e parcelado em ate 6x, de 24 h, sem desconto Pix', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'card' }));

    expect(response.status).toBe(200);
    const body = asaas.checkouts[0];
    expect(body.billingTypes).toEqual(['CREDIT_CARD']);
    expect(body.chargeTypes).toEqual(['DETACHED', 'INSTALLMENT']);
    expect(body.installment).toEqual({ maxInstallmentCount: 6 });
    expect(body.minutesToExpire).toBe(1440);
    expect(itemCents()).toEqual([10000, 1500]);
    const saved = await orderById(app, response.body.data.orderId);
    expect(saved.paymentMethod).toBe('card');
    expect(Number(saved.pixDiscount)).toBe(0);
    expect(Number(saved.total)).toBe(115);
  });
});

describe('ASA-03, ASA-20 e ASA-42: pedido e URLs de retorno', () => {
  it('responde o link do Asaas e deixa o pedido pendente com o checkout gravado', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'pix' }));

    expect(response.status).toBe(200);
    const saved = await orderById(app, response.body.data.orderId);
    expect(saved).toMatchObject({
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentCheckoutId: asaas.createdIds[0],
    });
    expect(response.body.data.checkoutUrl).toBe(
      `https://sandbox.asaas.com/checkoutSession/show?id=${asaas.createdIds[0]}`,
    );
    expect(response.body.data).not.toHaveProperty('stripeCheckoutSessionId');
  });

  it('envia a referencia do pedido, o retorno para a pagina de sucesso com o token e o cancelamento para o carrinho', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'card' }));

    const saved = await orderById(app, response.body.data.orderId);
    const body = asaas.checkouts[0];
    expect(body.externalReference).toBe(String(saved.id));
    expect(body.callback).toEqual({
      successUrl: `https://loja.test/checkout/sucesso?pedido=${saved.publicToken}`,
      expiredUrl: `https://loja.test/checkout/sucesso?pedido=${saved.publicToken}`,
      cancelUrl: 'https://loja.test/carrinho',
    });
  });
});

describe('ASA-32: Asaas indisponivel', () => {
  it('responde 502 com a mensagem de tentar de novo e cancela o pedido', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    asaas.failCheckouts(503);
    const before = await orderCount();

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'pix' }));

    expect(response.status).toBe(502);
    expect(response.body.error.message).toBe('Não foi possível iniciar o pagamento. Tente novamente.');
    expect(await orderCount()).toBe(before + 1);
    expect((await latestOrder()).status).toBe('canceled');
  });
});

describe('ASA-33: Asaas recusa os dados da cliente', () => {
  it('responde 400 com a mensagem de conferir os dados e cancela o pedido', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    asaas.failCheckouts(400);

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { paymentMethod: 'card' }));

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Confira nome, CPF, celular e endereço e tente novamente.');
    expect((await latestOrder()).status).toBe('canceled');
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
    expect(asaas.checkouts).toHaveLength(0);
  });
});
