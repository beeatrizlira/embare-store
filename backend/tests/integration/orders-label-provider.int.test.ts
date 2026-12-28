import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import {
  LabelProductsIncompleteError,
  LabelProviderError,
  type LabelOrder,
} from '../../src/modules/orders/application/ports';
import { MelhorEnvioLabelProvider } from '../../src/modules/orders/infrastructure/melhor-envio/label-provider';
import { melhorEnvio } from './setup/melhor-envio';
import { startStrapi, stopStrapi } from './setup/strapi';
import { RECIPIENT, createProduct } from './support/fixtures';
import { LABEL_URL, PURCHASE_PATH } from './support/melhor-envio-stub';

let app: Core.Strapi;
let provider: MelhorEnvioLabelProvider;

beforeAll(async () => {
  app = await startStrapi();
  provider = new MelhorEnvioLabelProvider(app);
});

afterAll(async () => {
  await stopStrapi(app);
});

async function labelOrder(): Promise<LabelOrder> {
  const product = await createProduct(app, { price: 100, stock: 5, name: `Colar ${Math.random().toString(36).slice(2, 6)}` });
  return {
    orderId: 1,
    orderNumber: 'PED-20261228-ABC123',
    serviceId: 2,
    recipient: { ...RECIPIENT, complement: '' },
    items: [{ productId: product.publishedId, quantity: 2, unitPrice: 100 }],
  };
}

describe('createCart', () => {
  it('PED-37: envia o carrinho com serviço, destinatário e produtos do banco e devolve o id', async () => {
    const order = await labelOrder();

    const cartId = await provider.createCart(order);

    expect(cartId).toBe('cart-test-uuid-1');
    const call = melhorEnvio.calls.find((candidate) => candidate.path === '/api/v2/me/cart');
    expect(call?.body).toMatchObject({
      service: 2,
      tag: 'PED-20261228-ABC123',
      to: { name: RECIPIENT.name, postal_code: RECIPIENT.zipcode },
      products: [{ quantity: 2, unitary_value: 100 }],
    });
  });

  it('PED-52: produto sem peso e medidas vira dados incompletos, sem chamar o Melhor Envio', async () => {
    const order = await labelOrder();
    await app.db
      .query('api::produto.produto')
      .updateMany({ where: { id: order.items[0].productId }, data: { weight: null } });

    await expect(provider.createCart(order)).rejects.toBeInstanceOf(LabelProductsIncompleteError);
    expect(melhorEnvio.calls).toEqual([]);
  });

  it('PED-48: erro HTTP vira erro da etapa de carrinho com o status, sem o corpo da resposta', async () => {
    melhorEnvio.failOn('/api/v2/me/cart', 422, { message: `documento inválido de ${RECIPIENT.name} ${RECIPIENT.cpf}` });

    const error = await provider.createCart(await labelOrder()).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(LabelProviderError);
    expect(error).toMatchObject({ stage: 'createCart', httpStatus: 422 });
    expect((error as Error).message).not.toContain(RECIPIENT.name);
    expect((error as Error).message).not.toContain(RECIPIENT.cpf);
  });
});

describe('findCart', () => {
  it.each([
    ['não pago', {}, { purchased: false, generated: false, canceled: false }],
    ['pago', { paid: true }, { purchased: true, generated: false, canceled: false }],
    ['gerado', { paid: true, generated: true }, { purchased: true, generated: true, canceled: false }],
    ['cancelado', { paid: true, canceled: true }, { purchased: true, generated: false, canceled: true }],
    ['expirado sem pagar', { expired: true }, { purchased: false, generated: false, canceled: true }],
  ])('PED-38 a PED-42: carrinho %s', async (_name, state, expected) => {
    melhorEnvio.seedCart('cart-existente', state);

    expect(await provider.findCart('cart-existente')).toEqual(expected);
    expect(melhorEnvio.calls).toEqual([{ method: 'GET', path: '/api/v2/me/orders/cart-existente', body: null }]);
  });

  it('PED-41: carrinho desconhecido (404) devolve null', async () => {
    expect(await provider.findCart('cart-apagado')).toBeNull();
  });

  it('PED-49: erro diferente de 404 vira erro da etapa de consulta', async () => {
    melhorEnvio.failOn('/api/v2/me/orders/', 500);

    await expect(provider.findCart('cart-existente')).rejects.toMatchObject({ stage: 'findCart', httpStatus: 500 });
  });
});

describe('compra, geração e impressão', () => {
  it('PED-37: compra, gera e imprime o carrinho e devolve o link', async () => {
    melhorEnvio.seedCart('cart-existente');

    await provider.purchase('cart-existente');
    await provider.generate('cart-existente');
    const url = await provider.print('cart-existente');

    expect(url).toBe(LABEL_URL);
    expect(melhorEnvio.carts.get('cart-existente')).toEqual({ paid: true, generated: true, canceled: false, expired: false });
    expect(melhorEnvio.calls.find((call) => call.path === PURCHASE_PATH)?.body).toEqual({ orders: ['cart-existente'] });
  });

  it('PED-50: erro na compra vira erro da etapa de compra', async () => {
    melhorEnvio.failOn(PURCHASE_PATH, 422);

    await expect(provider.purchase('cart-existente')).rejects.toMatchObject({ stage: 'purchase', httpStatus: 422 });
  });

  it('PED-51: geração recusada sem status HTTP vira erro da etapa de geração', async () => {
    melhorEnvio.seedCart('cart-existente');

    await expect(provider.generate('cart-existente')).rejects.toMatchObject({ stage: 'generate', httpStatus: null });
  });

  it('PED-51: erro na impressão vira erro da etapa de impressão', async () => {
    melhorEnvio.failOn('/api/v2/me/shipment/print', 500);

    await expect(provider.print('cart-existente')).rejects.toMatchObject({ stage: 'print', httpStatus: 500 });
  });
});
