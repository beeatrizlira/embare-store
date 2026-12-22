import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { asaas } from './setup/asaas';
import { startStrapi, stopStrapi } from './setup/strapi';
import { couponUsage, createCoupon, createPendingOrder, createProduct, orderById, stocksOf } from './support/fixtures';
import { post, sendAsaasNotice } from './support/http';

let app: Core.Strapi;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

const newCheckoutId = () => `chk_wh_${Math.random().toString(36).slice(2, 10)}`;

async function pendingOrder(options: { paymentMethod?: 'pix' | 'card'; couponLimit?: number; withCheckout?: boolean } = {}) {
  const product = await createProduct(app, { price: 100, stock: 3 });
  const coupon =
    options.couponLimit === undefined
      ? null
      : await createCoupon(app, {
          code: `ASA${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
          discountValue: 10,
          usageLimit: options.couponLimit,
        });
  const checkoutId = newCheckoutId();
  const order = await createPendingOrder(app, {
    productId: product.publishedId,
    unitPrice: 100,
    couponId: coupon?.id,
    paymentMethod: options.paymentMethod ?? 'pix',
    ...(options.withCheckout === false ? {} : { paymentCheckoutId: checkoutId }),
  });
  return { product, coupon, order, checkoutId, target: { checkoutId, orderId: order.id } };
}

describe('ASA-11: autenticacao do webhook', () => {
  it.each([
    ['sem o header', null],
    ['com token errado', 'token-errado-com-pelo-menos-32-caracteres-xx'],
  ])('%s responde 401 e nao altera o pedido nem consulta o Asaas', async (_case, token) => {
    const { order, checkoutId, target, product } = await pendingOrder();
    asaas.setPayments(checkoutId, [{ status: 'RECEIVED', value: 100 }]);

    const response = await sendAsaasNotice('CHECKOUT_PAID', target, token);

    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe('Token do webhook inválido.');
    expect(asaas.paymentQueries).toEqual([]);
    expect(await orderById(app, order.id)).toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid' });
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([3, 3]);
  });
});

describe('ASA-04, ASA-13 e ASA-25: Pix pago', () => {
  it('consulta as cobrancas do checkout, confirma o pedido, baixa o estoque e conta o cupom', async () => {
    const { product, coupon, order, checkoutId, target } = await pendingOrder({ couponLimit: 5 });
    asaas.setPayments(checkoutId, [{ status: 'RECEIVED', value: 100 }]);

    const response = await sendAsaasNotice('CHECKOUT_PAID', target);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ received: true, handled: true, updated: true });
    expect(asaas.paymentQueries).toEqual([checkoutId]);
    expect(await orderById(app, order.id)).toMatchObject({
      status: 'paid',
      paymentStatus: 'paid',
      stockApplied: true,
      needsReview: false,
    });
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([2, 2]);
    expect(await couponUsage(app, coupon!.id)).toBe(1);
  });
});

describe('ASA-09: cartao parcelado pago', () => {
  it('soma as 6 parcelas confirmadas do parcelamento do checkout e confirma o pedido', async () => {
    const { order, checkoutId, target } = await pendingOrder({ paymentMethod: 'card' });
    asaas.setInstallmentPayments(checkoutId, [
      ...Array.from({ length: 5 }, () => ({ status: 'CONFIRMED', value: 16.66 })),
      { status: 'CONFIRMED', value: 16.7 },
    ]);

    const response = await sendAsaasNotice('CHECKOUT_PAID', target);

    expect(response.status).toBe(200);
    expect(await orderById(app, order.id)).toMatchObject({ status: 'paid', paymentStatus: 'paid', needsReview: false });
  });
});

describe('ASA-13: cobrancas de outro checkout com o mesmo CPF', () => {
  it('CHECKOUT_EXPIRED cancela o pedido mesmo com parcelas pagas de outro pedido da mesma cliente', async () => {
    const paid = await pendingOrder({ paymentMethod: 'card' });
    asaas.setInstallmentPayments(paid.checkoutId, Array.from({ length: 6 }, () => ({ status: 'CONFIRMED', value: 16.66 })));
    const { order, target, product } = await pendingOrder();

    const response = await sendAsaasNotice('CHECKOUT_EXPIRED', target);

    expect(response.status).toBe(200);
    expect(await orderById(app, order.id)).toMatchObject({ status: 'canceled', paymentStatus: 'unpaid', needsReview: false });
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([3, 3]);
  });
});

describe('ASA-14: aviso nao confirmado pela API', () => {
  it('CHECKOUT_PAID com cobranca ainda pendente responde 200 e nao altera o pedido', async () => {
    const { product, order, checkoutId, target } = await pendingOrder();
    asaas.setPayments(checkoutId, [{ status: 'PENDING', value: 100 }]);

    const response = await sendAsaasNotice('CHECKOUT_PAID', target);

    expect(response.status).toBe(200);
    expect(response.body.updated).toBe(false);
    expect(await orderById(app, order.id)).toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid' });
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([3, 3]);
  });
});

describe('ASA-17: consulta ao Asaas falha', () => {
  it('responde 500 para o Asaas reenviar e nao altera o pedido', async () => {
    const { order, checkoutId, target } = await pendingOrder();
    asaas.setPayments(checkoutId, [{ status: 'RECEIVED', value: 100 }]);
    asaas.failPayments(503);

    const response = await sendAsaasNotice('CHECKOUT_PAID', target);

    expect(response.status).toBe(500);
    expect(await orderById(app, order.id)).toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid' });
  });
});

describe('ASA-05 e ASA-06: checkout expirado ou cancelado', () => {
  it.each(['CHECKOUT_EXPIRED', 'CHECKOUT_CANCELED'])('%s sem cobranca cancela o pedido nao pago', async (event) => {
    const { order, target } = await pendingOrder();

    const response = await sendAsaasNotice(event, target);

    expect(response.status).toBe(200);
    expect(await orderById(app, order.id)).toMatchObject({ status: 'canceled', paymentStatus: 'unpaid' });
  });
});

describe('ASA-30: Pix pago depois de expirado', () => {
  it('o pedido cancelado por expiracao fica pago e baixa o estoque', async () => {
    const { product, order, checkoutId, target } = await pendingOrder();
    await sendAsaasNotice('CHECKOUT_EXPIRED', target);
    expect((await orderById(app, order.id)).status).toBe('canceled');
    asaas.setPayments(checkoutId, [{ status: 'RECEIVED', value: 100 }]);

    const response = await sendAsaasNotice('CHECKOUT_PAID', target);

    expect(response.body.updated).toBe(true);
    expect(await orderById(app, order.id)).toMatchObject({ status: 'paid', paymentStatus: 'paid', stockApplied: true });
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([2, 2]);
  });
});

describe('ASA-16: avisos sem efeito', () => {
  it('evento fora da lista assinada responde 200 sem alterar o pedido', async () => {
    const { order, checkoutId, target } = await pendingOrder();
    asaas.setPayments(checkoutId, [{ status: 'RECEIVED', value: 100 }]);

    const response = await sendAsaasNotice('PAYMENT_CREATED', target);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ received: true, handled: false, updated: false });
    expect(await orderById(app, order.id)).toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid' });
  });

  it('checkout sem pedido responde 200 sem alterar nada', async () => {
    const response = await sendAsaasNotice('CHECKOUT_PAID', { checkoutId: newCheckoutId(), orderId: null });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ received: true, handled: true, updated: false });
    expect(asaas.paymentQueries).toEqual([]);
  });
});

describe('ASA-18: valor pago diferente do total', () => {
  it('fica pago e marcado para revisao com a nota', async () => {
    const { order, checkoutId, target } = await pendingOrder();
    asaas.setPayments(checkoutId, [{ status: 'RECEIVED', value: 90 }]);

    await sendAsaasNotice('CHECKOUT_PAID', target);

    const saved = await orderById(app, order.id);
    expect(saved).toMatchObject({ status: 'paid', paymentStatus: 'paid', needsReview: true });
    expect(saved.notes).toContain('Valor pago diferente do total do pedido.');
  });
});

describe('ASA-41: aviso antes de o checkout ser gravado no pedido', () => {
  it('acha o pedido pela referencia externa e consulta o checkout do aviso', async () => {
    const { order, checkoutId, target } = await pendingOrder({ withCheckout: false });
    asaas.setPayments(checkoutId, [{ status: 'RECEIVED', value: 100 }]);

    const response = await sendAsaasNotice('CHECKOUT_PAID', target);

    expect(response.body.updated).toBe(true);
    expect(asaas.paymentQueries).toEqual([checkoutId]);
    expect(await orderById(app, order.id)).toMatchObject({ status: 'paid', paymentStatus: 'paid' });
  });
});

describe('ASA-37: webhook do Stripe removido', () => {
  it('POST /api/stripe/webhook responde como uma rota inexistente', async () => {
    const unknown = await post('/rota-inexistente/webhook', {});

    const response = await post('/stripe/webhook', { id: 'evt_x', type: 'checkout.session.completed' });

    expect(unknown.status).toBe(405);
    expect(response.status).toBe(unknown.status);
    expect(response.body).toEqual(unknown.body);
  });
});
