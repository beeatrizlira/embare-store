import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import { DEFAULT_QUOTE } from './support/melhor-envio-stub';
import { RECIPIENT, createProduct } from './support/fixtures';
import { post } from './support/http';

const ROLE_UID = 'plugin::users-permissions.role';
const CLIENTE_UID = 'api::cliente.cliente';
const ORDER_UID = 'api::pedido.pedido';

let app: Core.Strapi;
let counter = 0;

const uniqueEmail = () => `checkout-${Date.now().toString(36)}${(counter += 1)}@cliente.test`;

async function account() {
  const email = uniqueEmail();
  const role = await app.db.query(ROLE_UID).findOne({ where: { type: 'authenticated' } });
  const user = await app.plugin('users-permissions').service('user').add({
    username: email,
    email,
    password: 'senha-forte-123',
    provider: 'local',
    confirmed: true,
    role: role.id,
  });
  const cliente = await app.db.query(CLIENTE_UID).create({ data: { user: user.id, fullName: 'Conta Teste' } });
  const jwt: string = app.plugin('users-permissions').service('jwt').issue({ id: user.id });
  return { email, userId: user.id as number, clienteId: cliente.id as number, jwt };
}

async function checkout(token: string | null, customerEmail = RECIPIENT.email) {
  const product = await createProduct(app, { price: 100, stock: 2 });
  const response = await post(
    '/checkout/session',
    {
      customerEmail,
      items: [{ productId: product.publishedId, quantity: 1 }],
      recipient_address: RECIPIENT,
      shipping_service_id: DEFAULT_QUOTE.id,
      paymentMethod: 'pix',
    },
    token ? { Authorization: `Bearer ${token}` } : {},
  );
  return response;
}

const savedOrder = (id: number) => app.db.query(ORDER_UID).findOne({ where: { id }, populate: ['cliente'] });

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

describe('CONTA-34: pedido de cliente logada', () => {
  it('grava o e-mail da conta, mesmo que o corpo traga outro', async () => {
    const { email, jwt } = await account();

    const response = await checkout(jwt, 'outra-pessoa@teste.local');

    expect(response.status).toBe(200);
    const order = await savedOrder(response.body.data.orderId);
    expect(order.customerEmail).toBe(email);
  });
});

describe('CONTA-35: pedido vinculado à conta', () => {
  it('com o JWT de uma conta confirmada grava o pedido no cliente da conta e o lista em /me/pedidos', async () => {
    const { clienteId, jwt } = await account();

    const response = await checkout(jwt);

    expect(response.status).toBe(200);
    const order = await savedOrder(response.body.data.orderId);
    expect(order.cliente?.id).toBe(clienteId);
    const list = await fetch(`http://127.0.0.1:${process.env.PORT}/api/me/pedidos`, { headers: { Authorization: `Bearer ${jwt}` } });
    expect(list.status).toBe(200);
    const body = (await list.json()) as { data: Array<{ orderNumber: string }> };
    expect(body.data.map((row) => row.orderNumber)).toEqual([order.orderNumber]);
  });
});

describe('CONTA-38: sessão vencida no checkout', () => {
  it('com Bearer inválido cria o pedido como convidada, com o e-mail enviado', async () => {
    const response = await checkout('token-invalido');

    expect(response.status).toBe(200);
    const order = await savedOrder(response.body.data.orderId);
    expect(order.customerEmail).toBe(RECIPIENT.email);
    expect(order.cliente).toBeNull();
  });

  it('com o JWT de uma conta excluída cria o pedido como convidada, com o e-mail enviado', async () => {
    const { userId, clienteId, jwt } = await account();
    await app.db.query(CLIENTE_UID).delete({ where: { id: clienteId } });
    await app.db.query('plugin::users-permissions.user').delete({ where: { id: userId } });

    const response = await checkout(jwt);

    expect(response.status).toBe(200);
    const order = await savedOrder(response.body.data.orderId);
    expect(order.customerEmail).toBe(RECIPIENT.email);
    expect(order.cliente).toBeNull();
  });
});
