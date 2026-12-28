import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import { RECIPIENT } from './support/fixtures';
import { READ_ORDERS, adminRequest, createAdmin, seedAdminOrder, type TestAdmin } from './support/orders-admin';

let app: Core.Strapi;
let superAdmin: TestAdmin;
let readerOnly: TestAdmin;
let noAccess: TestAdmin;

beforeAll(async () => {
  app = await startStrapi();
  superAdmin = await createAdmin(app, { permissions: 'super' });
  readerOnly = await createAdmin(app, { permissions: [READ_ORDERS] });
  noAccess = await createAdmin(app, { permissions: [] });
});

afterAll(async () => {
  await stopStrapi(app);
});

beforeEach(async () => {
  await app.db.query('api::pedido.pedido').deleteMany({ where: {} });
});

const list = (query = '', token: string | null = superAdmin.token) => adminRequest('GET', `/orders${query}`, token);

describe('PED-55/PED-56: acesso', () => {
  it('sem token responde 401 na lista e no detalhe', async () => {
    const order = await seedAdminOrder(app);

    expect((await list('', null)).status).toBe(401);
    expect((await adminRequest('GET', `/orders/${order.id}`, null)).status).toBe(401);
  });

  it('com token inválido responde 401', async () => {
    expect((await list('', 'token-invalido')).status).toBe(401);
  });

  it('admin sem permissão de leitura de Pedido recebe 403 na lista e no detalhe', async () => {
    const order = await seedAdminOrder(app);

    expect((await list('', noAccess.token)).status).toBe(403);
    expect((await adminRequest('GET', `/orders/${order.id}`, noAccess.token)).status).toBe(403);
  });

  it('admin com permissão de leitura de Pedido lê lista e detalhe', async () => {
    const order = await seedAdminOrder(app);

    expect((await list('', readerOnly.token)).status).toBe(200);
    expect((await adminRequest('GET', `/orders/${order.id}`, readerOnly.token)).status).toBe(200);
  });
});

describe('GET /pedidos-admin/orders', () => {
  it('PED-02: lista do mais recente ao mais antigo, só com os campos da lista', async () => {
    const older = await seedAdminOrder(app, { createdAt: new Date('2026-12-01T10:00:00.000Z') });
    const newer = await seedAdminOrder(app, {
      createdAt: new Date('2026-12-02T10:00:00.000Z'),
      needsReview: true,
      paymentMethod: 'card',
    });

    const response = await list();

    expect(response.status).toBe(200);
    expect(response.body.data.map((order: any) => order.id)).toEqual([newer.id, older.id]);
    expect(response.body.data[0]).toEqual({
      id: newer.id,
      orderNumber: newer.orderNumber,
      createdAt: '2026-12-02T10:00:00.000Z',
      customerName: RECIPIENT.name,
      customerEmail: 'cliente@teste.local',
      total: 186,
      paymentMethod: 'card',
      status: 'paid',
      needsReview: true,
    });
  });

  it('PED-03: filtra por status', async () => {
    await seedAdminOrder(app, { status: 'paid' });
    const delivered = await seedAdminOrder(app, { status: 'delivered' });

    const response = await list('?status=delivered');

    expect(response.body.data.map((order: any) => order.id)).toEqual([delivered.id]);
  });

  it('PED-04: status inválido responde 400 com a mensagem', async () => {
    const response = await list('?status=pago');

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Filtro de status inválido.');
  });

  it('PED-05: filtra os que precisam de revisão', async () => {
    await seedAdminOrder(app);
    const flagged = await seedAdminOrder(app, { needsReview: true });

    const response = await list('?needsReview=true');

    expect(response.body.data.map((order: any) => order.id)).toEqual([flagged.id]);
  });

  it('PED-06: busca por número, nome ou e-mail sem diferenciar maiúsculas', async () => {
    const byName = await seedAdminOrder(app, { customerName: 'Joana Prado' });
    const byEmail = await seedAdminOrder(app, { customerEmail: 'lu.mendes@exemplo.com' });
    const byNumber = await seedAdminOrder(app, { orderNumber: 'PED-20261201-XYZ789' });

    expect((await list('?q=joana')).body.data.map((order: any) => order.id)).toEqual([byName.id]);
    expect((await list('?q=LU.MENDES')).body.data.map((order: any) => order.id)).toEqual([byEmail.id]);
    expect((await list('?q=%20xyz789%20')).body.data.map((order: any) => order.id)).toEqual([byNumber.id]);
  });

  it('PED-07: pagina e responde a paginação', async () => {
    for (let day = 1; day <= 3; day++) {
      await seedAdminOrder(app, { createdAt: new Date(`2026-12-0${day}T10:00:00.000Z`) });
    }

    const response = await list('?page=2&pageSize=2');

    expect(response.body.data.map((order: any) => order.createdAt)).toEqual(['2026-12-01T10:00:00.000Z']);
    expect(response.body.meta.pagination).toEqual({ page: 2, pageSize: 2, pageCount: 2, total: 3 });
  });

  it('PED-08: página e tamanho inválidos usam os padrões', async () => {
    await seedAdminOrder(app);

    const response = await list('?page=abc&pageSize=-5');

    expect(response.body.meta.pagination).toEqual({ page: 1, pageSize: 20, pageCount: 1, total: 1 });
  });

  it('PED-65: busca com mais de 100 caracteres usa os 100 primeiros', async () => {
    const order = await seedAdminOrder(app, { customerName: 'a'.repeat(100) });

    const response = await list(`?q=${'a'.repeat(100)}b`);

    expect(response.body.data.map((row: any) => row.id)).toEqual([order.id]);
  });

  it('PED-66: sem resultados responde lista vazia, total 0 e uma página', async () => {
    await seedAdminOrder(app);

    const response = await list('?q=ninguem-com-esse-nome');

    expect(response.body).toEqual({ data: [], meta: { pagination: { page: 1, pageSize: 20, pageCount: 1, total: 0 } } });
  });

  it('PED-67: sem nome da cliente usa o nome do destinatário', async () => {
    await seedAdminOrder(app, { customerName: null });

    expect((await list()).body.data[0].customerName).toBe(RECIPIENT.name);
  });
});

describe('GET /pedidos-admin/orders/:id', () => {
  it('PED-12/PED-13: responde o detalhe com itens, valores, frete, endereço em linhas e ações', async () => {
    const order = await seedAdminOrder(app, { shipping_tracking_code: null });

    const response = await adminRequest('GET', `/orders/${order.id}`, superAdmin.token);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      id: order.id,
      orderNumber: order.orderNumber,
      status: 'paid',
      paymentStatus: 'paid',
      paymentMethod: 'pix',
      customer: { name: RECIPIENT.name, email: 'cliente@teste.local' },
      dates: { createdAt: new Date(order.createdAt).toISOString(), paidAt: '2026-12-01T12:05:00.000Z', canceledAt: null },
      items: [{ productName: 'Anel Lua', variantDescription: 'Prata / 16', quantity: 2, unitPrice: 100, lineTotal: 200 }],
      totals: { subtotal: 200, couponCode: 'BEMVINDA', couponDiscount: 20, pixDiscount: 9, shipping: 15, total: 186 },
      shipping: { service: 'PAC', carrier: 'Correios', deadlineDays: 5, trackingCode: null, labelUrl: null },
      addressLines: ['Cliente Teste', 'Rua A, 1 - Apto 45', 'Centro - Sao Paulo/SP', 'CEP 01001-000'],
      review: { needed: false, reason: null, reviewedAt: null, reviewedBy: null },
      actions: ['generateLabel', 'ship'],
    });
  });

  it('PED-14: pedido inexistente ou id não numérico responde 404 com a mensagem', async () => {
    for (const id of ['999999', 'abc', '0']) {
      const response = await adminRequest('GET', `/orders/${id}`, superAdmin.token);
      expect(response.status).toBe(404);
      expect(response.body.error.message).toBe('Pedido não encontrado.');
    }
  });

  it('PED-15: lista e detalhe não trazem token público, CPF, telefone, checkout nem carrinho', async () => {
    const order = await seedAdminOrder(app, { melhor_envio_cart_id: 'cart-uuid-secreto' });

    const detail = JSON.stringify((await adminRequest('GET', `/orders/${order.id}`, superAdmin.token)).body);
    const rows = JSON.stringify((await list()).body);

    for (const body of [detail, rows]) {
      for (const forbidden of [order.publicToken, order.paymentCheckoutId, 'cart-uuid-secreto', RECIPIENT.cpf, RECIPIENT.phone]) {
        expect(body).not.toContain(forbidden);
      }
      expect(body).not.toMatch(/publicToken|paymentCheckoutId|melhor_envio_cart_id|"cpf"|"phone"/);
    }
  });
});
