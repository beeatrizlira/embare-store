import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { configureAccounts } from '../../src/modules/accounts/infrastructure/strapi/configure-accounts';
import { startStrapi, stopStrapi } from './setup/strapi';
import { post } from './support/http';

const ROLE_UID = 'plugin::users-permissions.role';
const PERMISSION_UID = 'plugin::users-permissions.permission';
const CATALOG_ACTION = 'api::produto.produto.find';

const AUTHENTICATED_EXPECTED = [
  'api::cliente.cliente.me',
  'api::cliente.cliente.updateMe',
  'api::conta.conta.changePassword',
  'api::conta.conta.deleteAccount',
  'api::pedido.pedido.me',
  'api::pedido.pedido.meOne',
  'plugin::users-permissions.user.me',
];

let app: Core.Strapi;
let advancedAfterBoot: any;
let publicAuthAfterBoot: string[];

async function actionsOf(type: string): Promise<string[]> {
  const role = await app.db.query(ROLE_UID).findOne({ where: { type } });
  const rows = await app.db.query(PERMISSION_UID).findMany({ where: { role: { id: role.id } } });
  return rows.map((row: { action: string }) => row.action).sort();
}

const advancedSettings = () => app.store({ type: 'plugin', name: 'users-permissions' }).get({ key: 'advanced' }) as Promise<any>;

beforeAll(async () => {
  app = await startStrapi();
  advancedAfterBoot = await advancedSettings();
  publicAuthAfterBoot = (await actionsOf('public')).filter((action) => action.startsWith('plugin::users-permissions.auth.'));
  const publicRole = await app.db.query(ROLE_UID).findOne({ where: { type: 'public' } });
  await app.db.query(PERMISSION_UID).create({ data: { action: CATALOG_ACTION, role: publicRole.id } });
  await configureAccounts(app);
});

afterAll(async () => {
  await stopStrapi(app);
});

describe('CONTA-53: configuração do users-permissions', () => {
  it('fecha ao público as rotas /api/auth do Strapi, mantendo o catálogo liberado', async () => {
    const email = 'curiosa@cliente.test';

    const register = await post('/auth/local/register', { username: email, email, password: 'senha-forte-1' });
    const login = await post('/auth/local', { identifier: email, password: 'senha-forte-1' });
    const forgot = await post('/auth/forgot-password', { email });

    expect([register.status, login.status, forgot.status]).toEqual([403, 403, 403]);
    expect((await actionsOf('public')).filter((action) => action.startsWith('plugin::users-permissions.auth.'))).toEqual([]);
    expect(await actionsOf('public')).toContain(CATALOG_ACTION);
  });

  it('o papel Authenticated tem exatamente as permissões do design', async () => {
    expect(await actionsOf('authenticated')).toEqual(AUTHENTICATED_EXPECTED);
  });

  it('a inicialização já desliga o cadastro do Strapi, liga a confirmação de e-mail e fecha /api/auth, sem passo manual', () => {
    expect(advancedAfterBoot).toMatchObject({ allow_register: false, email_confirmation: true });
    expect(publicAuthAfterBoot).toEqual([]);
  });

  it('desliga o cadastro do Strapi e liga a confirmação de e-mail e o e-mail único, mantendo as outras chaves', async () => {
    expect(await advancedSettings()).toMatchObject({
      allow_register: false,
      email_confirmation: true,
      unique_email: true,
      default_role: 'authenticated',
    });
  });

  it('rodar de novo não duplica permissões nem muda a configuração', async () => {
    const before = await advancedSettings();

    await configureAccounts(app);
    await configureAccounts(app);

    expect(await actionsOf('authenticated')).toEqual(AUTHENTICATED_EXPECTED);
    expect((await actionsOf('public')).filter((action) => action === CATALOG_ACTION)).toHaveLength(1);
    expect(await advancedSettings()).toEqual(before);
  });
});
