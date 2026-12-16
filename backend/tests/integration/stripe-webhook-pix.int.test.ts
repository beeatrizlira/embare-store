import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import {
  couponUsage,
  createCoupon,
  createPendingOrder,
  createProduct,
  orderById,
  paidSession,
  stocksOf,
} from './support/fixtures';
import { sendStripeEvent } from './support/http';

let app: Core.Strapi;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

async function pendingPixOrder(options: { couponLimit?: number } = {}) {
  const product = await createProduct(app, { price: 100, stock: 3 });
  const coupon =
    options.couponLimit === undefined
      ? null
      : await createCoupon(app, {
          code: `PIX${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
          discountValue: 10,
          usageLimit: options.couponLimit,
        });
  const order = await createPendingOrder(app, { productId: product.publishedId, unitPrice: 100, couponId: coupon?.id });
  return { product, coupon, order };
}

const unpaidPixSession = (orderId: number) =>
  paidSession(orderId, { payment_status: 'unpaid', payment_method_types: ['pix'] });

describe('PAY-10 e PAY-11: sessao Pix concluida sem pagamento', () => {
  it('mantem o pedido pendente', async () => {
    const { order } = await pendingPixOrder();

    const response = await sendStripeEvent('checkout.session.completed', unpaidPixSession(order.id));

    expect(response.status).toBe(200);
    const saved = await orderById(app, order.id);
    expect(saved).toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid', stockApplied: false });
  });

  it('nao altera o estoque', async () => {
    const { product, order } = await pendingPixOrder();

    await sendStripeEvent('checkout.session.completed', unpaidPixSession(order.id));

    expect(await stocksOf(app, 'product', product.documentId)).toEqual([3, 3]);
  });
});

describe('PAY-12: Pix pago depois', () => {
  it('confirma o pagamento, baixa o estoque e conta o cupom', async () => {
    const { product, coupon, order } = await pendingPixOrder({ couponLimit: 5 });
    await sendStripeEvent('checkout.session.completed', unpaidPixSession(order.id));

    const response = await sendStripeEvent(
      'checkout.session.async_payment_succeeded',
      paidSession(order.id, { payment_method_types: ['pix'] }),
    );

    expect(response.status).toBe(200);
    expect(response.body.updated).toBe(true);
    const saved = await orderById(app, order.id);
    expect(saved).toMatchObject({ status: 'paid', paymentStatus: 'paid', stockApplied: true, needsReview: false });
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([2, 2]);
    expect(await couponUsage(app, coupon!.id)).toBe(1);
  });
});

describe('PAY-13: Pix com falha', () => {
  it('marca o pedido nao pago como payment_failed', async () => {
    const { order } = await pendingPixOrder();

    await sendStripeEvent('checkout.session.async_payment_failed', unpaidPixSession(order.id));

    const saved = await orderById(app, order.id);
    expect(saved).toMatchObject({ status: 'payment_failed', paymentStatus: 'failed' });
  });
});

describe('PAY-14: Pix expirado', () => {
  it('cancela o pedido nao pago', async () => {
    const { order } = await pendingPixOrder();

    await sendStripeEvent('checkout.session.expired', unpaidPixSession(order.id));

    const saved = await orderById(app, order.id);
    expect(saved.status).toBe('canceled');
    expect(saved.paymentStatus).toBe('unpaid');
  });
});
