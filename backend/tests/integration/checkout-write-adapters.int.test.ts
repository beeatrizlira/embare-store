import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { Money } from '../../src/modules/checkout/domain/money';
import { calculateOrderTotals } from '../../src/modules/checkout/domain/pricing';
import { InsufficientStockError } from '../../src/modules/checkout/application/ports';
import { StrapiCouponUsage, StrapiInventory } from '../../src/modules/checkout/infrastructure/strapi/inventory';
import { StrapiLabelScheduler } from '../../src/modules/checkout/infrastructure/strapi/label-scheduler';
import { StrapiOrderRepository } from '../../src/modules/checkout/infrastructure/strapi/order-repository';
import { StrapiTransactionRunner } from '../../src/modules/checkout/infrastructure/strapi/transaction-runner';
import { melhorEnvio } from './setup/melhor-envio';
import { startStrapi, stopStrapi } from './setup/strapi';
import {
  RECIPIENT,
  couponUsage,
  createCoupon,
  createProduct,
  createVariant,
  orderById,
  stocksOf,
} from './support/fixtures';

let app: Core.Strapi;
let inventory: StrapiInventory;
let coupons: StrapiCouponUsage;
let transactions: StrapiTransactionRunner;

beforeAll(async () => {
  app = await startStrapi();
  inventory = new StrapiInventory(app);
  coupons = new StrapiCouponUsage(app);
  transactions = new StrapiTransactionRunner(app);
});

afterAll(async () => {
  await stopStrapi(app);
});

const item = (productId: number, quantity: number, productVariantId: number | null = null) => ({
  productId,
  productVariantId,
  quantity,
  productName: 'Anel Teste',
});

async function waitFor<T>(read: () => Promise<T>, done: (value: T) => boolean, timeoutMs = 5000) {
  const started = Date.now();
  let value = await read();
  while (!done(value) && Date.now() - started < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    value = await read();
  }
  return value;
}

describe('StrapiInventory', () => {
  it('PAY-32: baixa o estoque nas versoes rascunho e publicada', async () => {
    const product = await createProduct(app, { price: 100, stock: 5 });

    await transactions.run((tx) => inventory.decrease([item(product.publishedId, 2)], tx));

    const stocks = await stocksOf(app, 'product', product.documentId);
    expect(stocks.length).toBeGreaterThanOrEqual(2);
    expect(stocks.every((stock: number) => stock === 3)).toBe(true);
  });

  it('PAY-34: devolve o estoque nas versoes rascunho e publicada', async () => {
    const product = await createProduct(app, { price: 100, stock: 5 });

    await transactions.run((tx) => inventory.increase([item(product.publishedId, 2)], tx));

    const stocks = await stocksOf(app, 'product', product.documentId);
    expect(stocks.every((stock: number) => stock === 7)).toBe(true);
  });

  it('baixa o estoque da variante sem mexer no produto', async () => {
    const product = await createProduct(app, { price: 100, stock: 5 });
    const variant = await createVariant(app, product, { price: 150, stock: 4 });

    await transactions.run((tx) => inventory.decrease([item(product.publishedId, 1, variant.publishedId)], tx));

    expect((await stocksOf(app, 'variant', variant.documentId)).every((stock: number) => stock === 3)).toBe(true);
    expect((await stocksOf(app, 'product', product.documentId)).every((stock: number) => stock === 5)).toBe(true);
  });

  it('PAY-32: falta de estoque lanca InsufficientStockError e a transacao nao baixa nada', async () => {
    const product = await createProduct(app, { price: 100, stock: 1 });

    await expect(
      transactions.run((tx) => inventory.decrease([item(product.publishedId, 2)], tx)),
    ).rejects.toThrow(InsufficientStockError);
    await expect(
      transactions.run((tx) => inventory.decrease([item(product.publishedId, 2)], tx)),
    ).rejects.toThrow('Anel Teste: pedido 2, disponível 1');

    expect((await stocksOf(app, 'product', product.documentId)).every((stock: number) => stock === 1)).toBe(true);
  });
});

describe('StrapiCouponUsage', () => {
  it('PAY-33: cupom no limite nao registra uso', async () => {
    const coupon = await createCoupon(app, { code: 'LIMITE1', discountValue: 10, usageLimit: 1 });

    const first = await transactions.run((tx) => coupons.register(coupon.id, tx));
    const second = await transactions.run((tx) => coupons.register(coupon.id, tx));

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(await couponUsage(app, coupon.id)).toBe(1);
  });

  it('PAY-34: libera um uso do cupom', async () => {
    const coupon = await createCoupon(app, { code: 'LIBERA', discountValue: 10, usageLimit: 5 });
    await transactions.run((tx) => coupons.register(coupon.id, tx));

    await transactions.run((tx) => coupons.release(coupon.id, tx));

    expect(await couponUsage(app, coupon.id)).toBe(0);
  });
});

describe('StrapiLabelScheduler', () => {
  it('PAY-37: agenda a geracao da etiqueta do pedido', async () => {
    const product = await createProduct(app, { price: 100, stock: 5 });
    const lines = [
      {
        productId: product.publishedId,
        variantId: null,
        name: 'Anel Etiqueta',
        quantity: 1,
        unitPrice: Money.fromCents(10_000),
        lineTotal: Money.fromCents(10_000),
      },
    ];
    const order = await new StrapiOrderRepository(app).create({
      customerEmail: 'cliente@teste.local',
      userId: null,
      paymentMethod: 'card',
      lines,
      totals: calculateOrderTotals({
        lines: [Money.fromCents(10_000)],
        couponDiscount: Money.zero(),
        shipping: Money.fromCents(1_500),
        method: 'card',
      }),
      coupon: null,
      shipping: { serviceId: 1, name: 'PAC', carrier: 'Correios', price: Money.fromCents(1_500), deadline: 5 },
      recipient: { ...RECIPIENT, complement: '' },
    });

    await app.db
      .query('api::pedido.pedido')
      .updateMany({ where: { id: order.id }, data: { status: 'paid', paymentStatus: 'paid' } });

    new StrapiLabelScheduler(app).schedule(order.id);

    const saved = await waitFor(
      () => orderById(app, order.id),
      (row) => Boolean(row.melhor_envio_label_url),
    );
    expect(saved.melhor_envio_label_url).toBe('https://melhorenvio.test/etiqueta.pdf');
    expect(melhorEnvio.calls.map((call) => call.path)).toContain('/api/v2/me/cart');
  });
});
