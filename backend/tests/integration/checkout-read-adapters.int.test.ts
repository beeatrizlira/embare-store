import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { InvalidCheckoutInputError } from '../../src/modules/checkout/domain/errors';
import { Money } from '../../src/modules/checkout/domain/money';
import { StrapiCatalog } from '../../src/modules/checkout/infrastructure/strapi/catalog';
import { StrapiCouponValidator } from '../../src/modules/checkout/infrastructure/strapi/coupon-validator';
import { StrapiShippingQuoter } from '../../src/modules/checkout/infrastructure/strapi/shipping-quoter';
import { melhorEnvio } from './setup/melhor-envio';
import { startStrapi, stopStrapi } from './setup/strapi';
import { createCoupon, createProduct, createVariant } from './support/fixtures';

let app: Core.Strapi;
let catalog: StrapiCatalog;
let coupons: StrapiCouponValidator;
let shipping: StrapiShippingQuoter;

beforeAll(async () => {
  app = await startStrapi();
  catalog = new StrapiCatalog(app, 'http://127.0.0.1:1340');
  coupons = new StrapiCouponValidator(app);
  shipping = new StrapiShippingQuoter(app);
});

afterAll(async () => {
  await stopStrapi(app);
});

describe('StrapiCatalog', () => {
  it('PAY-09: usa o preco do produto gravado no banco', async () => {
    const product = await createProduct(app, { price: 100, stock: 5, name: 'Anel Catalogo' });

    const row = await app.db.query('api::produto.produto').findOne({ where: { id: product.publishedId } });

    const [line] = await catalog.price([{ productId: product.publishedId, productVariantId: null, quantity: 2 }]);

    expect(line).toMatchObject({
      productId: product.publishedId,
      variantId: null,
      name: 'Anel Catalogo',
      slug: row.slug,
      quantity: 2,
    });
    expect(line.unitPrice.cents).toBe(10_000);
    expect(line.lineTotal.cents).toBe(20_000);
  });

  it('PAY-09: usa o preco da variante quando o item tem variante', async () => {
    const product = await createProduct(app, { price: 100, stock: 5 });
    const variant = await createVariant(app, product, { price: 150, stock: 5 });

    const [line] = await catalog.price([
      { productId: product.publishedId, productVariantId: variant.publishedId, quantity: 1 },
    ]);

    expect(line.variantId).toBe(variant.publishedId);
    expect(line.unitPrice.cents).toBe(15_000);
    expect(line.lineTotal.cents).toBe(15_000);
  });

  it('recusa quantidade acima do estoque', async () => {
    const product = await createProduct(app, { price: 100, stock: 1, name: 'Anel Unico' });

    await expect(
      catalog.price([{ productId: product.publishedId, productVariantId: null, quantity: 2 }]),
    ).rejects.toThrow('Estoque insuficiente para Anel Unico. Disponivel: 1.');
  });

  it('recusa produto inexistente', async () => {
    await expect(catalog.price([{ productId: 999_999, productVariantId: null, quantity: 1 }])).rejects.toThrow(
      'Produto 999999 nao encontrado.',
    );
  });
});

describe('StrapiCouponValidator', () => {
  it('devolve o cupom com o desconto em centavos', async () => {
    const coupon = await createCoupon(app, { code: 'ADAPT20', discountValue: 20 });

    const applied = await coupons.validate('ADAPT20', Money.fromCents(20_000), {
      email: 'cliente@teste.local',
      userId: null,
    });

    expect(applied.couponId).toBe(coupon.id);
    expect(applied.code).toBe('ADAPT20');
    expect(applied.discount.cents).toBe(2_000);
  });

  it('recusa cupom inexistente com a mensagem do servico de cupons', async () => {
    await expect(
      coupons.validate('NAOEXISTE', Money.fromCents(20_000), { email: 'cliente@teste.local', userId: null }),
    ).rejects.toThrow(new InvalidCheckoutInputError('Cupom nao encontrado.'));
  });
});

describe('StrapiShippingQuoter', () => {
  it('cota o frete escolhido pelo servico de frete', async () => {
    const product = await createProduct(app, { price: 100, stock: 5 });

    const quote = await shipping.quote(
      '01001000',
      [{ productId: product.publishedId, productVariantId: null, quantity: 1 }],
      1,
    );

    expect(quote).toEqual({
      serviceId: 1,
      name: 'PAC',
      carrier: 'Correios',
      price: Money.fromCents(1_500),
      deadline: 5,
    });
    expect(melhorEnvio.calls.map((call) => call.path)).toEqual(['/api/v2/me/shipment/calculate']);
  });

  it('recusa servico de frete que nao foi oferecido', async () => {
    const product = await createProduct(app, { price: 100, stock: 5 });

    await expect(
      shipping.quote('01001000', [{ productId: product.publishedId, productVariantId: null, quantity: 1 }], 99),
    ).rejects.toThrow('A opcao de frete escolhida nao esta mais disponivel. Calcule o frete novamente.');
  });

  it('recusa checkout sem servico de frete', async () => {
    const product = await createProduct(app, { price: 100, stock: 5 });

    await expect(
      shipping.quote('01001000', [{ productId: product.publishedId, productVariantId: null, quantity: 1 }], null),
    ).rejects.toThrow('Escolha uma opcao de frete.');
  });
});
