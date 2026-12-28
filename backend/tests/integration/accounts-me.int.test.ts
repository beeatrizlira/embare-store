import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import { seedAdminOrder } from './support/orders-admin';

const ROLE_UID = 'plugin::users-permissions.role';
const CLIENTE_UID = 'api::cliente.cliente';
const ORDER_UID = 'api::pedido.pedido';

const SUMMARY_KEYS = ['createdAt', 'orderNumber', 'status', 'total'];
const DETAIL_KEYS = [
  'addressLines',
  'couponCode',
  'couponDiscount',
  'createdAt',
  'items',
  'orderNumber',
  'paymentMethod',
  'pixDiscount',
  'shippingCarrier',
  'shippingDeadline',
  'shippingService',
  'shippingTotal',
  'status',
  'subtotal',
  'total',
  'trackingCode',
];

const ADDRESS = {
  zipcode: '01001-000',
  street: 'Praça da Sé',
  number: '100',
  complement: 'Apto 4',
  neighborhood: 'Sé',
  city: 'São Paulo',
  state: 'SP',
};

const VALID_PROFILE = { fullName: 'Ana Souza', phone: '(11) 98888-7777', cpf: '529.982.247-25', shippingAddress: ADDRESS };

let app: Core.Strapi;
let counter = 0;

const uniqueEmail = () => `me-${Date.now().toString(36)}${(counter += 1)}@cliente.test`;

async function call(method: 'GET' | 'PUT', path: string, token?: string, body?: unknown) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`http://127.0.0.1:${process.env.PORT}/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json().catch(() => null)) as any };
}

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

async function seedOrder(customerEmail: string, createdAt: string, clienteId?: number) {
  const order = await seedAdminOrder(app, { customerEmail, createdAt: new Date(createdAt) });
  if (clienteId) await app.db.query(ORDER_UID).update({ where: { id: order.id }, data: { cliente: clienteId } });
  return order;
}

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

describe('CONTA-33 e CONTA-53: rotas da conta logada sem token', () => {
  it('respondem 401 ou 403 sem dados', async () => {
    const { clienteId, email } = await account();
    const order = await seedOrder(email, '2026-12-01T10:00:00Z', clienteId);

    const responses = await Promise.all([
      call('GET', '/clientes/me'),
      call('PUT', '/clientes/me', undefined, VALID_PROFILE),
      call('GET', '/me/pedidos'),
      call('GET', `/me/pedidos/${order.orderNumber}`),
    ]);

    for (const response of responses) {
      expect([401, 403]).toContain(response.status);
      expect(response.body?.data ?? null).toBeNull();
      expect(JSON.stringify(response.body)).not.toContain(order.orderNumber);
    }
  });
});

describe('CONTA-34 e CONTA-43: GET /clientes/me', () => {
  it('devolve os dados da conta com o e-mail, pela permissão dada no bootstrap', async () => {
    const { email, jwt } = await account();

    expect(await call('GET', '/clientes/me', jwt)).toEqual({
      status: 200,
      body: { data: { email, fullName: 'Conta Teste', phone: '', cpf: '', shippingAddress: null } },
    });
  });
});

describe('CONTA-39 a CONTA-42: PUT /clientes/me', () => {
  it('grava os dados normalizados e ignora campos fora da lista', async () => {
    const { email, jwt, clienteId } = await account();

    const saved = await call('PUT', '/clientes/me', jwt, { ...VALID_PROFILE, birthDate: '1990-01-01', email: 'outra@cliente.test' });

    const expected = {
      email,
      fullName: 'Ana Souza',
      phone: '11988887777',
      cpf: '52998224725',
      shippingAddress: { ...ADDRESS, zipcode: '01001000' },
    };
    expect(saved).toEqual({ status: 200, body: { data: expected } });
    expect(await call('GET', '/clientes/me', jwt)).toEqual({ status: 200, body: { data: expected } });
    expect((await app.db.query(CLIENTE_UID).findOne({ where: { id: clienteId } })).birthDate).toBeNull();
  });

  it('CONTA-42: endereço com campo faltando, CEP sem 8 dígitos ou UF inexistente → 400 sem gravar nada', async () => {
    const { jwt } = await account();
    const before = await call('GET', '/clientes/me', jwt);
    const { city: _city, ...withoutCity } = ADDRESS;

    const missing = await call('PUT', '/clientes/me', jwt, { ...VALID_PROFILE, shippingAddress: withoutCity });
    const badZip = await call('PUT', '/clientes/me', jwt, { ...VALID_PROFILE, shippingAddress: { ...ADDRESS, zipcode: '0100100' } });
    const badState = await call('PUT', '/clientes/me', jwt, { ...VALID_PROFILE, shippingAddress: { ...ADDRESS, state: 'XX' } });

    expect(missing).toEqual({ status: 400, body: { error: { code: 'validation', fields: { city: 'required' } } } });
    expect(badZip).toEqual({ status: 400, body: { error: { code: 'validation', fields: { zipcode: 'invalid_zipcode' } } } });
    expect(badState).toEqual({ status: 400, body: { error: { code: 'validation', fields: { state: 'invalid_state' } } } });
    expect(await call('GET', '/clientes/me', jwt)).toEqual(before);
  });

  it('CONTA-41: CPF de outra conta → 409 cpf_taken', async () => {
    const owner = await account();
    const other = await account();
    await call('PUT', '/clientes/me', owner.jwt, { ...VALID_PROFILE, cpf: '111.444.777-35' });

    expect(await call('PUT', '/clientes/me', other.jwt, { ...VALID_PROFILE, cpf: '11144477735' })).toEqual({
      status: 409,
      body: { error: { code: 'cpf_taken' } },
    });
    expect((await call('GET', '/clientes/me', other.jwt)).body.data.cpf).toBe('');
  });
});

describe('CONTA-27 e CONTA-32: GET /me/pedidos', () => {
  it('lista os pedidos da conta e os de convidada com o mesmo e-mail, 10 por página, só com as chaves do resumo', async () => {
    const { email, jwt, clienteId } = await account();
    const other = await account();
    const created = [];
    for (let day = 1; day <= 10; day += 1) {
      created.push(await seedOrder(email, `2026-10-${String(day).padStart(2, '0')}T10:00:00Z`, clienteId));
    }
    const guest = await seedOrder(email.toUpperCase(), '2026-10-20T10:00:00Z');
    await seedOrder(email, '2026-10-21T10:00:00Z', other.clienteId);
    await seedOrder(`outra-${email}`, '2026-10-22T10:00:00Z');

    const first = await call('GET', '/me/pedidos', jwt);
    const second = await call('GET', '/me/pedidos?page=2', jwt);
    const invalid = await call('GET', '/me/pedidos?page=abc', jwt);

    expect(first.status).toBe(200);
    expect(first.body.data.map((row: { orderNumber: string }) => row.orderNumber)).toEqual([
      guest.orderNumber,
      ...created.slice(1).reverse().map((order) => order.orderNumber),
    ]);
    expect(first.body.meta).toEqual({ pagination: { page: 1, pageSize: 10, pageCount: 2, total: 11 } });
    for (const row of first.body.data) expect(Object.keys(row).sort()).toEqual(SUMMARY_KEYS);
    expect(first.body.data[0]).toEqual({ orderNumber: guest.orderNumber, createdAt: '2026-10-20T10:00:00.000Z', status: 'paid', total: 186 });
    expect(second.body).toEqual({
      data: [{ orderNumber: created[0].orderNumber, createdAt: '2026-10-01T10:00:00.000Z', status: 'paid', total: 186 }],
      meta: { pagination: { page: 2, pageSize: 10, pageCount: 2, total: 11 } },
    });
    expect(invalid.body.meta.pagination.page).toBe(1);
    expect(JSON.stringify(first.body)).not.toContain(guest.publicToken);
  });

  it('CONTA-29: conta sem pedidos recebe a lista vazia', async () => {
    const { jwt } = await account();

    expect(await call('GET', '/me/pedidos', jwt)).toEqual({
      status: 200,
      body: { data: [], meta: { pagination: { page: 1, pageSize: 10, pageCount: 1, total: 0 } } },
    });
  });
});

describe('CONTA-30 a CONTA-32: GET /me/pedidos/:orderNumber', () => {
  it('devolve o detalhe do pedido da conta com exatamente as chaves permitidas', async () => {
    const { email, jwt, clienteId } = await account();
    const order = await seedOrder(email, '2026-12-05T10:00:00Z', clienteId);

    const response = await call('GET', `/me/pedidos/${order.orderNumber}`, jwt);

    expect(response.status).toBe(200);
    expect(Object.keys(response.body)).toEqual(['data']);
    expect(Object.keys(response.body.data).sort()).toEqual(DETAIL_KEYS);
    expect(response.body.data).toMatchObject({ orderNumber: order.orderNumber, status: 'paid', total: 186, paymentMethod: 'pix' });
    const serialized = JSON.stringify(response.body);
    for (const secret of [order.publicToken, order.paymentCheckoutId, '12345678909', '11999999999']) {
      expect(serialized).not.toContain(secret);
    }
    expect(serialized).not.toContain('publicToken');
  });

  it('CONTA-31: pedido de outra conta e pedido inexistente → 404 com o mesmo corpo', async () => {
    const { email, jwt } = await account();
    const other = await account();
    const foreign = await seedOrder(email, '2026-12-06T10:00:00Z', other.clienteId);

    const notOwn = await call('GET', `/me/pedidos/${foreign.orderNumber}`, jwt);
    const missing = await call('GET', '/me/pedidos/PED-QUE-NAO-EXISTE', jwt);

    expect(notOwn).toEqual({ status: 404, body: { error: { code: 'not_found' } } });
    expect(missing).toEqual(notOwn);
  });
});
