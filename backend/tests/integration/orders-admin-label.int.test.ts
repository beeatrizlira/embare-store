import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { melhorEnvio } from './setup/melhor-envio';
import { startStrapi, stopStrapi } from './setup/strapi';
import { RECIPIENT, createProduct } from './support/fixtures';
import { captureLogs, expectNoPersonalData } from './support/logs';
import { LABEL_URL, PURCHASE_PATH } from './support/melhor-envio-stub';
import { READ_ORDERS, adminRequest, createAdmin, orderRow, seedAdminOrder, type TestAdmin } from './support/orders-admin';

const FULL_FLOW = ['/api/v2/me/cart', PURCHASE_PATH, '/api/v2/me/shipment/generate', '/api/v2/me/shipment/print'];

let app: Core.Strapi;
let editor: TestAdmin;
let readerOnly: TestAdmin;

beforeAll(async () => {
  app = await startStrapi();
  editor = await createAdmin(app, { permissions: 'super' });
  readerOnly = await createAdmin(app, { permissions: [READ_ORDERS] });
});

afterAll(async () => {
  await stopStrapi(app);
});

beforeEach(async () => {
  await app.db.query('api::pedido.pedido').deleteMany({ where: {} });
});

async function labelableOrder(overrides: Record<string, unknown> = {}) {
  const product = await createProduct(app, { price: 100, stock: 5 });
  return seedAdminOrder(app, overrides, [{ productId: product.publishedId, quantity: 2, unitPrice: 100 }]);
}

const generate = (id: number, token: string | null = editor.token) => adminRequest('POST', `/orders/${id}/label`, token);
const paths = () => melhorEnvio.calls.map((call) => call.path);

describe('POST /orders/:id/label', () => {
  it('PED-37/PED-47: cria o envio, compra, gera, imprime, grava o link e libera a trava', async () => {
    const order = await labelableOrder();

    const response = await generate(order.id);

    expect(response.status).toBe(200);
    expect(response.body.data.shipping.labelUrl).toBe(LABEL_URL);
    expect(response.body.data.actions).toEqual(['ship']);
    expect(paths()).toEqual(FULL_FLOW);
    expect(await orderRow(app, order.id)).toMatchObject({
      melhor_envio_cart_id: 'cart-test-uuid-1',
      melhor_envio_label_url: LABEL_URL,
      melhor_envio_lock_at: null,
      status: 'paid',
    });
  });

  it('PED-51/PED-38: falha ao gerar responde 502 e a nova tentativa não compra de novo', async () => {
    const order = await labelableOrder();
    melhorEnvio.failOn('/api/v2/me/shipment/generate', 500);

    const failed = await generate(order.id);

    expect(failed.status).toBe(502);
    expect(failed.body.error.message).toBe(
      'A etiqueta já foi comprada, mas o Melhor Envio não liberou o arquivo. Tente de novo em alguns minutos; ela não será comprada outra vez.',
    );
    expect(await orderRow(app, order.id)).toMatchObject({ melhor_envio_cart_id: 'cart-test-uuid-1', melhor_envio_lock_at: null, melhor_envio_label_url: null });

    melhorEnvio.clearFailures();
    const retried = await generate(order.id);

    expect(retried.status).toBe(200);
    expect(retried.body.data.shipping.labelUrl).toBe(LABEL_URL);
    expect(melhorEnvio.purchases()).toBe(1);
    expect(paths().filter((path) => path === '/api/v2/me/cart')).toHaveLength(1);
    expect(paths()).toContain('/api/v2/me/orders/cart-test-uuid-1');
  });

  it('PED-50: falha na compra responde 502 com a mensagem da carteira e mantém o carrinho', async () => {
    const order = await labelableOrder();
    melhorEnvio.failOn(PURCHASE_PATH, 422);

    const response = await generate(order.id);

    expect(response.status).toBe(502);
    expect(response.body.error.message).toBe(
      'O Melhor Envio não concluiu a compra da etiqueta. Confira o saldo da carteira no Melhor Envio e tente de novo.',
    );
    expect((await orderRow(app, order.id)).melhor_envio_cart_id).toBe('cart-test-uuid-1');
  });

  it('PED-39: carrinho já pago no Melhor Envio não é comprado de novo', async () => {
    melhorEnvio.seedCart('cart-pago', { paid: true });
    const order = await labelableOrder({ melhor_envio_cart_id: 'cart-pago' });

    const response = await generate(order.id);

    expect(response.status).toBe(200);
    expect(paths()).toEqual(['/api/v2/me/orders/cart-pago', '/api/v2/me/shipment/generate', '/api/v2/me/shipment/print']);
  });

  it('PED-40: carrinho já gerado só imprime', async () => {
    melhorEnvio.seedCart('cart-gerado', { paid: true, generated: true });
    const order = await labelableOrder({ melhor_envio_cart_id: 'cart-gerado' });

    expect((await generate(order.id)).status).toBe(200);
    expect(paths()).toEqual(['/api/v2/me/orders/cart-gerado', '/api/v2/me/shipment/print']);
  });

  it('PED-41: carrinho que o Melhor Envio não conhece é criado de novo', async () => {
    const order = await labelableOrder({ melhor_envio_cart_id: 'cart-sumido' });

    expect((await generate(order.id)).status).toBe(200);
    expect(paths()).toEqual(['/api/v2/me/orders/cart-sumido', ...FULL_FLOW]);
    expect((await orderRow(app, order.id)).melhor_envio_cart_id).toBe('cart-test-uuid-1');
  });

  it('PED-42: carrinho cancelado no Melhor Envio responde 409 sem comprar', async () => {
    melhorEnvio.seedCart('cart-cancelado', { paid: true, canceled: true });
    const order = await labelableOrder({ melhor_envio_cart_id: 'cart-cancelado' });

    const response = await generate(order.id);

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe(
      'A etiqueta deste pedido foi cancelada no Melhor Envio. Gere uma nova pelo painel do Melhor Envio.',
    );
    expect(melhorEnvio.purchases()).toBe(0);
    expect((await orderRow(app, order.id)).melhor_envio_lock_at).toBeNull();
  });

  it('PED-42: carrinho expirado no Melhor Envio responde 409 sem comprar', async () => {
    melhorEnvio.seedCart('cart-expirado', { expired: true });
    const order = await labelableOrder({ melhor_envio_cart_id: 'cart-expirado' });

    const response = await generate(order.id);

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe(
      'A etiqueta deste pedido foi cancelada no Melhor Envio. Gere uma nova pelo painel do Melhor Envio.',
    );
    expect(melhorEnvio.purchases()).toBe(0);
    expect(paths()).toEqual(['/api/v2/me/orders/cart-expirado']);
    expect(await orderRow(app, order.id)).toMatchObject({ melhor_envio_lock_at: null, melhor_envio_label_url: null });
  });

  it('PED-43: pedido com etiqueta responde 409 sem chamar o Melhor Envio', async () => {
    const order = await labelableOrder({ melhor_envio_label_url: 'https://melhorenvio.test/antiga.pdf' });

    const response = await generate(order.id);

    expect(response.status).toBe(409);
    expect(melhorEnvio.calls).toEqual([]);
  });

  it('PED-19: link de etiqueta vazio no banco conta como sem etiqueta e a etiqueta é gerada', async () => {
    const order = await labelableOrder({ melhor_envio_label_url: '' });

    const before = await adminRequest('GET', `/orders/${order.id}`, editor.token);
    expect(before.body.data.shipping.labelUrl).toBeNull();
    expect(before.body.data.actions).toContain('generateLabel');

    const response = await generate(order.id);

    expect(response.status).toBe(200);
    expect(response.body.data.shipping.labelUrl).toBe(LABEL_URL);
    expect(melhorEnvio.purchases()).toBe(1);
  });

  it.each(['pending_payment', 'shipped', 'canceled', 'refunded'])('PED-44: pedido %s responde 409 sem chamar o Melhor Envio', async (status) => {
    const order = await labelableOrder({ status });

    expect((await generate(order.id)).status).toBe(409);
    expect(melhorEnvio.calls).toEqual([]);
  });

  it('PED-45: trava pega há menos de 5 minutos responde 409 sem chamar o Melhor Envio', async () => {
    const lockedAt = new Date(Date.now() - 60_000);
    const order = await labelableOrder({ melhor_envio_lock_at: lockedAt });

    const response = await generate(order.id);

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('A etiqueta já está sendo gerada. Aguarde um minuto e recarregue a página.');
    expect(melhorEnvio.calls).toEqual([]);
    expect(new Date((await orderRow(app, order.id)).melhor_envio_lock_at).getTime()).toBe(lockedAt.getTime());
  });

  it('PED-46: trava de mais de 5 minutos é assumida e a etiqueta é gerada', async () => {
    const order = await labelableOrder({ melhor_envio_lock_at: new Date(Date.now() - 6 * 60_000) });

    expect((await generate(order.id)).status).toBe(200);
    expect((await orderRow(app, order.id)).melhor_envio_lock_at).toBeNull();
  });

  it('a marca antiga "gerando" não impede a geração', async () => {
    const order = await labelableOrder({ melhor_envio_cart_id: 'gerando' });

    expect((await generate(order.id)).status).toBe(200);
    expect(paths()).toEqual(FULL_FLOW);
  });

  it('PED-45: duas gerações simultâneas compram no máximo uma vez', async () => {
    const order = await labelableOrder();

    const responses = await Promise.all([generate(order.id), generate(order.id)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(melhorEnvio.purchases()).toBe(1);
    expect((await orderRow(app, order.id)).melhor_envio_label_url).toBe(LABEL_URL);
  });

  it.each([
    ['sem serviço de frete', { shipping_service_id: null }],
    ['sem endereço', { recipient_address: null }],
  ])('PED-52: %s responde 422 sem chamar o Melhor Envio', async (_name, overrides) => {
    const order = await labelableOrder(overrides);

    const response = await generate(order.id);

    expect(response.status).toBe(422);
    expect(response.body.error.message).toBe(
      'Faltam dados do frete, do endereço ou dos produtos (peso e medidas) para gerar a etiqueta.',
    );
    expect(melhorEnvio.calls).toEqual([]);
  });

  it('PED-52: produto sem peso responde 422, sem chamar o Melhor Envio, e libera a trava', async () => {
    const order = await labelableOrder();
    await app.db
      .query('api::produto.produto')
      .updateMany({ where: { id: order.items[0].productId }, data: { weight: null } });

    const response = await generate(order.id);

    expect(response.status).toBe(422);
    expect(melhorEnvio.calls).toEqual([]);
    expect((await orderRow(app, order.id)).melhor_envio_lock_at).toBeNull();
  });

  it('PED-55/PED-57: sem token 401 e admin só com leitura 403, sem chamar o Melhor Envio', async () => {
    const order = await labelableOrder();

    expect((await generate(order.id, null)).status).toBe(401);
    expect((await generate(order.id, readerOnly.token)).status).toBe(403);
    expect(melhorEnvio.calls).toEqual([]);
  });

  it('PED-60/PED-59: logs da falha e do sucesso sem dados da cliente em nenhuma chamada de log', async () => {
    const logs = captureLogs(app);
    try {
      const order = await labelableOrder();
      const body = { message: `CPF ${RECIPIENT.cpf} de ${RECIPIENT.name}, ${RECIPIENT.street} ${RECIPIENT.zipcode}, ${RECIPIENT.phone}` };
      for (const path of ['/api/v2/me/cart', PURCHASE_PATH]) {
        melhorEnvio.failOn(path, 422, body);
        await generate(order.id);
        melhorEnvio.clearFailures();
      }
      await generate(order.id);

      const own = (level: 'error' | 'info') => logs.lines(level).filter((line) => line.includes('[pedidos-admin]'));
      expect(own('error')).toEqual([
        `[pedidos-admin] etiqueta do pedido ${order.id} falhou na etapa createCart (Melhor Envio HTTP 422)`,
        `[pedidos-admin] etiqueta do pedido ${order.id} falhou na etapa purchase (Melhor Envio HTTP 422)`,
      ]);
      expect(own('info')).toEqual([`[pedidos-admin] pedido ${order.id}: generateLabel por admin ${editor.id}`]);
      expectNoPersonalData(logs.allText());
    } finally {
      logs.restore();
    }
  });
});
