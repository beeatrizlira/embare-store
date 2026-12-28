import type { Core } from '@strapi/strapi';
import { RECIPIENT } from './fixtures';

const ORDER_UID = 'api::pedido.pedido';

let counter = 0;
const nextSuffix = () => `${Date.now().toString(36)}${(counter += 1)}${Math.random().toString(36).slice(2, 6)}`;

export interface SeedOrderItem {
  productId: number;
  quantity: number;
  unitPrice: number;
  productName?: string;
  variantDescription?: string;
}

const DEFAULT_ITEM: SeedOrderItem = {
  productId: 1,
  productName: 'Anel Lua',
  variantDescription: 'Prata / 16',
  quantity: 2,
  unitPrice: 100,
};

export async function seedAdminOrder(
  app: Core.Strapi,
  overrides: Record<string, unknown> = {},
  items: SeedOrderItem[] = [DEFAULT_ITEM],
): Promise<any> {
  const suffix = nextSuffix();
  const lines = items.map((item) => ({
    productName: item.productName ?? 'Anel Teste',
    ...item,
    lineTotal: item.unitPrice * item.quantity,
  }));
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const discountTotal = subtotal >= 100 ? 20 : 0;
  const pixDiscount = subtotal >= 100 ? 9 : 0;
  const created = await app.documents(ORDER_UID as any).create({
    data: {
      orderNumber: `PED-ADM-${suffix}`.toUpperCase(),
      customerEmail: 'cliente@teste.local',
      customerName: RECIPIENT.name,
      status: 'paid',
      paymentStatus: 'paid',
      paymentMethod: 'pix',
      currency: 'BRL',
      items: lines,
      subtotal,
      discountTotal,
      pixDiscount,
      shippingTotal: 15,
      total: subtotal - discountTotal - pixDiscount + 15,
      couponCode: 'BEMVINDA',
      shipping_service: 'PAC',
      shipping_carrier: 'Correios',
      shipping_service_id: 1,
      shipping_price: 15,
      shipping_deadline: 5,
      recipient_address: { ...RECIPIENT, complement: 'Apto 45' },
      publicToken: `token-publico-${suffix}`,
      paymentCheckoutId: `chk_adm_${suffix}`,
      paidAt: new Date('2026-12-01T12:05:00.000Z'),
    } as any,
  });
  const row = await app.db.query(ORDER_UID).findOne({ where: { documentId: created.documentId } });
  if (Object.keys(overrides).length > 0) {
    await app.db.query(ORDER_UID).updateMany({ where: { id: row.id }, data: overrides });
  }
  return app.db.query(ORDER_UID).findOne({ where: { id: row.id }, populate: { items: true } });
}

export async function orderRow(app: Core.Strapi, id: number): Promise<any> {
  return app.db.query(ORDER_UID).findOne({ where: { id } });
}

export interface AdminPermission {
  action: string;
  subject?: string;
}

export const READ_ORDERS: AdminPermission = { action: 'plugin::content-manager.explorer.read', subject: ORDER_UID };
export const UPDATE_ORDERS: AdminPermission = { action: 'plugin::content-manager.explorer.update', subject: ORDER_UID };

export interface TestAdmin {
  id: number;
  token: string;
}

const origin = () => `http://127.0.0.1:${process.env.PORT}`;

export async function createAdmin(
  app: Core.Strapi,
  options: { permissions: 'super' | AdminPermission[]; firstname?: string; lastname?: string | null },
): Promise<TestAdmin> {
  const roles = app.service('admin::role') as any;
  const users = app.service('admin::user') as any;
  const suffix = nextSuffix();

  let roleId: number;
  if (options.permissions === 'super') {
    roleId = (await roles.getSuperAdmin()).id;
  } else {
    const role = await roles.create({ name: `Teste ${suffix}`, description: 'Papel de teste' });
    await roles.assignPermissions(role.id, options.permissions);
    roleId = role.id;
  }

  const email = `admin-${suffix}@loja.test`;
  const password = 'SenhaForte123';
  const user = await users.create({
    email,
    firstname: options.firstname ?? 'Beatriz',
    lastname: options.lastname === undefined ? 'Lira' : options.lastname,
    password,
    isActive: true,
    roles: [roleId],
  });

  const response = await fetch(`${origin()}/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = (await response.json()) as any;
  if (!body?.data?.token) throw new Error(`login de admin falhou: HTTP ${response.status}`);
  return { id: user.id, token: body.data.token };
}

export interface AdminResult {
  status: number;
  body: any;
}

export async function adminRequest(
  method: 'GET' | 'POST',
  path: string,
  token: string | null,
  body?: unknown,
): Promise<AdminResult> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${origin()}/pedidos-admin${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
