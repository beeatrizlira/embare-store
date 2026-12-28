import type { Core } from '@strapi/strapi';

const ROLE_UID = 'plugin::users-permissions.role';
const PERMISSION_UID = 'plugin::users-permissions.permission';
const STRAPI_AUTH_PREFIX = 'plugin::users-permissions.auth.';

export const AUTHENTICATED_ACTIONS = [
  'api::cliente.cliente.me',
  'api::cliente.cliente.updateMe',
  'api::pedido.pedido.me',
  'api::pedido.pedido.meOne',
  'api::conta.conta.changePassword',
  'api::conta.conta.deleteAccount',
];

const AUTHENTICATED_REMOVED = ['plugin::users-permissions.auth.changePassword'];

type Row = Record<string, any>;

async function configureAdvancedSettings(strapi: Core.Strapi): Promise<void> {
  const store = strapi.store({ type: 'plugin', name: 'users-permissions' });
  const current = ((await store.get({ key: 'advanced' })) ?? {}) as Row;
  await store.set({ key: 'advanced', value: { ...current, allow_register: false, email_confirmation: true, unique_email: true } });
}

async function roleId(strapi: Core.Strapi, type: string): Promise<number> {
  const role = await strapi.db.query(ROLE_UID).findOne({ where: { type }, select: ['id'] });
  return role.id;
}

async function permissionsOf(strapi: Core.Strapi, role: number): Promise<Row[]> {
  return strapi.db.query(PERMISSION_UID).findMany({ where: { role: { id: role } }, select: ['id', 'action'] });
}

async function remove(strapi: Core.Strapi, permissions: Row[]): Promise<void> {
  for (const permission of permissions) {
    await strapi.db.query(PERMISSION_UID).delete({ where: { id: permission.id } });
  }
}

export async function configureAccounts(strapi: Core.Strapi): Promise<void> {
  await configureAdvancedSettings(strapi);

  const publicRole = await roleId(strapi, 'public');
  const publicPermissions = await permissionsOf(strapi, publicRole);
  await remove(strapi, publicPermissions.filter((permission) => String(permission.action).startsWith(STRAPI_AUTH_PREFIX)));

  const authenticatedRole = await roleId(strapi, 'authenticated');
  const authenticatedPermissions = await permissionsOf(strapi, authenticatedRole);
  await remove(strapi, authenticatedPermissions.filter((permission) => AUTHENTICATED_REMOVED.includes(permission.action)));

  const granted = new Set(authenticatedPermissions.map((permission) => permission.action));
  for (const action of AUTHENTICATED_ACTIONS.filter((candidate) => !granted.has(candidate))) {
    await strapi.db.query(PERMISSION_UID).create({ data: { action, role: authenticatedRole } });
  }
}
