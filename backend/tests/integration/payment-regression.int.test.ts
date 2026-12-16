import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { melhorEnvio } from './setup/melhor-envio';
import { startStrapi, stopStrapi } from './setup/strapi';
import { stripeFake } from './setup/stripe';
import {
  RECIPIENT,
  couponUsage,
  createCoupon,
  createPendingOrder,
  createProduct,
  orderById,
  paidSession,
  stocksOf,
} from './support/fixtures';
import { post, sendStripeEvent } from './support/http';

let app: Core.Strapi;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

const refundOf = (orderId: number, refunded: boolean) => ({
  id: `ch_${orderId}_${Math.random().toString(36).slice(2, 6)}`,
  refunded,
  payment_intent: `pi_${orderId}`,
  metadata: { orderId: String(orderId) },
});

async function paidOrder(options: { stock: number; couponLimit?: number | null }) {
  const product = await createProduct(app, { price: 100, stock: options.stock });
  const coupon =
    options.couponLimit === undefined
      ? null
      : await createCoupon(app, {
          code: `REG${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
          discountValue: 10,
          usageLimit: options.couponLimit,
        });
  const order = await createPendingOrder(app, {
    productId: product.publishedId,
    unitPrice: 100,
    couponId: coupon?.id,
  });
  await sendStripeEvent('checkout.session.completed', paidSession(order.id));
  return { product, coupon, order };
}

async function setStock(documentId: string, stock: number) {
  await app.db.query('api::produto.produto').updateMany({ where: { documentId }, data: { stock } });
}

async function waitFor<T>(read: () => Promise<T>, done: (value: T) => boolean, timeoutMs = 5000) {
  const started = Date.now();
  let value = await read();
  while (!done(value) && Date.now() - started < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    value = await read();
  }
  return value;
}

const checkoutBody = (productId: number, overrides: Record<string, unknown> = {}) => ({
  customerEmail: RECIPIENT.email,
  items: [{ productId, quantity: 1 }],
  recipient_address: RECIPIENT,
  shipping_service_id: 1,
  paymentMethod: 'card',
  ...overrides,
});

describe('PAY-31: pagamento confirmado repetido', () => {
  it('baixa o estoque e conta o cupom uma unica vez', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    const coupon = await createCoupon(app, { code: 'DUPLICADO', discountValue: 10, usageLimit: 5 });
    const order = await createPendingOrder(app, {
      productId: product.publishedId,
      unitPrice: 100,
      couponId: coupon.id,
    });

    const responses = await Promise.all([
      sendStripeEvent('checkout.session.completed', paidSession(order.id)),
      sendStripeEvent('checkout.session.completed', paidSession(order.id)),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(responses.filter((response) => response.body.updated === true)).toHaveLength(1);
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([1, 1]);
    expect(await couponUsage(app, coupon.id)).toBe(1);
    const saved = await orderById(app, order.id);
    expect(saved).toMatchObject({ paymentStatus: 'paid', status: 'paid', stockApplied: true, needsReview: false });
  });
});

describe('PAY-32: pagamento confirmado sem estoque', () => {
  it('fica pago, em revisao, sem aplicar estoque', async () => {
    const { product, order } = await paidOrder({ stock: 0 });

    const saved = await orderById(app, order.id);
    expect(saved).toMatchObject({ paymentStatus: 'paid', needsReview: true, stockApplied: false });
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([0, 0]);
  });
});

describe('PAY-33: cupom acima do limite', () => {
  it('marca o pedido para revisao', async () => {
    const { coupon, product } = await paidOrder({ stock: 5, couponLimit: 1 });
    const second = await createPendingOrder(app, {
      productId: product.publishedId,
      unitPrice: 100,
      couponId: coupon!.id,
    });

    await sendStripeEvent('checkout.session.completed', paidSession(second.id));

    expect((await orderById(app, second.id)).needsReview).toBe(true);
    expect(await couponUsage(app, coupon!.id)).toBe(1);
  });
});

describe('PAY-34: reembolso total', () => {
  it('devolve o estoque uma vez e libera o cupom quando o estoque foi aplicado', async () => {
    const { product, coupon, order } = await paidOrder({ stock: 3, couponLimit: 5 });
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([2, 2]);

    await sendStripeEvent('charge.refunded', refundOf(order.id, true));
    await sendStripeEvent('charge.refunded', refundOf(order.id, true));

    expect(await stocksOf(app, 'product', product.documentId)).toEqual([3, 3]);
    expect(await couponUsage(app, coupon!.id)).toBe(0);
    expect(await orderById(app, order.id)).toMatchObject({ status: 'refunded', paymentStatus: 'refunded' });
  });

  it('nao mexe no estoque quando o estoque nao tinha sido aplicado', async () => {
    const { product, order } = await paidOrder({ stock: 0 });

    await sendStripeEvent('charge.refunded', refundOf(order.id, true));

    expect(await stocksOf(app, 'product', product.documentId)).toEqual([0, 0]);
    expect((await orderById(app, order.id)).paymentStatus).toBe('refunded');
  });
});

describe('PAY-35: reembolso parcial', () => {
  it('passa para partially_refunded sem alterar o estoque', async () => {
    const { product, order } = await paidOrder({ stock: 3 });

    await sendStripeEvent('charge.refunded', refundOf(order.id, false));

    expect((await orderById(app, order.id)).paymentStatus).toBe('partially_refunded');
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([2, 2]);
  });
});

describe('PAY-36: falha ou expiracao depois de pago', () => {
  it.each([
    ['payment_intent.payment_failed', (id: number) => ({ id: `pi_${id}`, metadata: { orderId: String(id) } })],
    ['checkout.session.async_payment_failed', (id: number) => paidSession(id, { payment_status: 'unpaid' })],
    ['checkout.session.expired', (id: number) => paidSession(id, { payment_status: 'unpaid' })],
  ])('%s mantem o pedido pago', async (type, objectFor) => {
    const { order } = await paidOrder({ stock: 3 });

    await sendStripeEvent(type, objectFor(order.id));

    expect(await orderById(app, order.id)).toMatchObject({ status: 'paid', paymentStatus: 'paid' });
  });
});

describe('PAY-37: etiqueta de frete', () => {
  it('agenda a etiqueta quando o pagamento e confirmado sem revisao', async () => {
    const product = await createProduct(app, { price: 100, stock: 3 });
    const checkout = await post('/checkout/session', checkoutBody(product.publishedId));
    expect(checkout.status).toBe(200);
    const orderId = checkout.body.data.orderId;

    await sendStripeEvent(
      'checkout.session.completed',
      paidSession(orderId, { id: checkout.body.data.stripeCheckoutSessionId }),
    );

    const saved = await waitFor(
      () => orderById(app, orderId),
      (order) => Boolean(order.melhor_envio_label_url),
    );
    expect(saved.melhor_envio_label_url).toBe('https://melhorenvio.test/etiqueta.pdf');
    expect(melhorEnvio.calls.map((call) => call.path)).toContain('/api/v2/me/cart');
  });

  it('nao agenda a etiqueta quando o pedido precisa de revisao', async () => {
    const product = await createProduct(app, { price: 100, stock: 1 });
    const checkout = await post('/checkout/session', checkoutBody(product.publishedId));
    expect(checkout.status).toBe(200);
    const orderId = checkout.body.data.orderId;
    await setStock(product.documentId, 0);

    await sendStripeEvent(
      'checkout.session.completed',
      paidSession(orderId, { id: checkout.body.data.stripeCheckoutSessionId }),
    );
    await new Promise((resolve) => setTimeout(resolve, 1000));

    const saved = await orderById(app, orderId);
    expect(saved.needsReview).toBe(true);
    expect(saved.melhor_envio_cart_id).toBeNull();
    expect(melhorEnvio.calls.map((call) => call.path)).not.toContain('/api/v2/me/cart');
  });
});

describe('pagamento pendente e expirado (comportamento atual)', () => {
  it('sessao concluida sem pagamento nao confirma nem baixa estoque', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    const order = await createPendingOrder(app, { productId: product.publishedId, unitPrice: 100 });

    await sendStripeEvent('checkout.session.completed', paidSession(order.id, { payment_status: 'unpaid' }));

    expect(await orderById(app, order.id)).toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid' });
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([2, 2]);
  });

  it('sessao expirada cancela o pedido nao pago', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });
    const order = await createPendingOrder(app, { productId: product.publishedId, unitPrice: 100 });

    await sendStripeEvent('checkout.session.expired', paidSession(order.id, { payment_status: 'unpaid' }));

    expect((await orderById(app, order.id)).status).toBe('canceled');
  });

  it('recusa webhook com assinatura invalida', async () => {
    const response = await post('/stripe/webhook', '{"id":"evt_x"}', { 'stripe-signature': 't=1,v1=abc' });

    expect(response.status).toBe(400);
  });
});

describe('validacoes do checkout (comportamento atual)', () => {
  it('recusa checkout sem frete escolhido', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });

    const response = await post('/checkout/session', checkoutBody(product.publishedId, { shipping_service_id: undefined }));

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Escolha uma opcao de frete.');
  });

  it('recusa checkout sem endereco completo', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });

    const response = await post(
      '/checkout/session',
      checkoutBody(product.publishedId, { recipient_address: { ...RECIPIENT, street: '' } }),
    );

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe(
      'Preencha nome, CPF, telefone, e-mail e o endereco completo para a entrega.',
    );
  });

  it('recusa quantidade acima do limite', async () => {
    const product = await createProduct(app, { price: 100, stock: 100 });

    const response = await post(
      '/checkout/session',
      checkoutBody(product.publishedId, { items: [{ productId: product.publishedId, quantity: 50 }] }),
    );

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Quantidade maxima por item: 20 unidades.');
  });

  it('ignora precos e totais enviados pelo navegador', async () => {
    const product = await createProduct(app, { price: 100, stock: 2 });

    const response = await post(
      '/checkout/session',
      checkoutBody(product.publishedId, { shipping_price: 0.01, subtotal: 1, total: 1, discountTotal: 99 }),
    );

    expect(response.status).toBe(200);
    const saved = await orderById(app, response.body.data.orderId);
    expect(Number(saved.subtotal)).toBe(100);
    expect(Number(saved.shippingTotal)).toBe(15);
    expect(Number(saved.total)).toBe(115);
    expect(stripeFake.sessions).toHaveLength(1);
    expect(stripeFake.sessions[0]['line_items[0][price_data][unit_amount]']).toBe('10000');
    expect(stripeFake.sessions[0]['line_items[1][price_data][unit_amount]']).toBe('1500');
  });
});
