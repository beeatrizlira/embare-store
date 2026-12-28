import { createRequire } from 'node:module';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import { captureLogs, expectNoPersonalData, type CapturedLogs } from './support/logs';
import { seedAdminOrder } from './support/orders-admin';
import { installResendStub } from './support/resend-stub';

const { accountAttempts } = createRequire(__filename)(
  path.resolve(__dirname, '../../dist/src/modules/accounts/infrastructure/http/attempt-limit.js'),
);

const USER_UID = 'plugin::users-permissions.user';
const CLIENTE_UID = 'api::cliente.cliente';
const ORDER_UID = 'api::pedido.pedido';
const FROM = 'Embare Pearls <conta@loja.test>';
const EMAIL_ENV = { RESEND_API_KEY: 're_chave_de_teste_do_resend', EMAIL_FROM: FROM };
const PASSWORD = 'senha-forte-123';
const CONFIRMATION_LINK = /https:\/\/loja\.test\/confirmar-email\?confirmation=([^\s"<]+)/;
const RESET_LINK = /https:\/\/loja\.test\/redefinir-senha\?code=([^\s"<]+)/;

const resend = installResendStub();
let app: Core.Strapi;
let logs: CapturedLogs;
let counter = 0;
const secrets: string[] = [];

const uniqueEmail = (prefix = 'conta') => `${prefix}-${Date.now().toString(36)}${(counter += 1)}@cliente.test`;

async function call(method: 'GET' | 'POST', path: string, body?: unknown, token?: string) {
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

const post = (path: string, body: unknown, token?: string) => call('POST', path, body, token);

function linkFrom(email: string, pattern: RegExp, index = -1): string {
  const sent = resend.to(email);
  const message = sent.at(index);
  const match = message ? pattern.exec(message.body.text) : null;
  if (!match) throw new Error(`link não encontrado no e-mail ${index}`);
  const token = decodeURIComponent(match[1]);
  secrets.push(token);
  return token;
}

const userByEmail = (email: string) => app.db.query(USER_UID).findOne({ where: { email }, populate: ['role'] });

async function register(email: string, password = PASSWORD, name = 'Ana Teste') {
  secrets.push(email, password);
  return post('/conta/cadastro', { name, email, password });
}

async function confirmedAccount(email = uniqueEmail(), password = PASSWORD) {
  expect((await register(email, password)).status).toBe(200);
  expect((await post('/conta/confirmar', { confirmation: linkFrom(email, CONFIRMATION_LINK) })).status).toBe(200);
  const login = await post('/conta/entrar', { email, password });
  expect(login.status).toBe(200);
  const user = await userByEmail(email);
  return { email, password, jwt: login.body.jwt as string, userId: user.id as number };
}

async function sixTimes(attempt: (index: number) => Promise<{ status: number }>): Promise<number[]> {
  const statuses: number[] = [];
  for (let index = 0; index < 6; index += 1) statuses.push((await attempt(index)).status);
  return statuses;
}

function expectCleanLogs() {
  const text = logs.allText();
  expectNoPersonalData(text);
  for (const secret of secrets) {
    if (text.includes(secret)) throw new Error(`log contém dado pessoal ou segredo: ${JSON.stringify(secret)}`);
  }
}

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
  resend.restore();
});

beforeEach(() => {
  resend.reset();
  accountAttempts.reset();
  secrets.length = 0;
  for (const [name, value] of Object.entries(EMAIL_ENV)) vi.stubEnv(name, value);
  logs = captureLogs(app);
});

afterEach(() => {
  expectCleanLogs();
  logs.restore();
  vi.unstubAllEnvs();
});

describe('CONTA-01, CONTA-02, CONTA-08 e CONTA-12: fluxo completo com o Resend falso', () => {
  it('cadastro → link do e-mail → confirmar → entrar → JWT aceito em /clientes/me', async () => {
    const email = uniqueEmail();

    const created = await register(email);

    expect(created).toEqual({ status: 200, body: { ok: true } });
    const user = await userByEmail(email);
    expect(user).toMatchObject({ confirmed: false, blocked: false, username: email });
    const cliente = await app.db.query(CLIENTE_UID).findOne({ where: { user: { id: user.id } } });
    expect(cliente.fullName).toBe('Ana Teste');
    const [message] = resend.to(email);
    expect(message.body).toMatchObject({ from: FROM, to: [email], subject: 'Confirme seu e-mail — Embare Pearls' });
    expect(logs.lines('info')).toContain(`[email] conta ${user.id}: confirmação enviada`);

    expect(await post('/conta/entrar', { email, password: PASSWORD })).toEqual({ status: 403, body: { error: { code: 'not_confirmed' } } });

    const confirmation = linkFrom(email, CONFIRMATION_LINK);
    expect(await post('/conta/confirmar', { confirmation })).toEqual({ status: 200, body: { ok: true } });

    const login = await post('/conta/entrar', { email: email.toUpperCase(), password: PASSWORD });
    expect(login.status).toBe(200);
    expect(Object.keys(login.body)).toEqual(['jwt']);
    secrets.push(login.body.jwt);

    const me = await call('GET', '/clientes/me', undefined, login.body.jwt);
    expect(me.status).toBe(200);
    expect(me.body.data.fullName).toBe('Ana Teste');
  });
});

describe('CONTA-04 a CONTA-07: cadastro inválido', () => {
  it('responde 400 com o código de cada campo e não cria a conta', async () => {
    const email = uniqueEmail();

    const invalid = await post('/conta/cadastro', { name: '   ', email: 'nao-e-email', password: 'curta12' });
    const long = await post('/conta/cadastro', { name: 'Ana', email, password: 'a'.repeat(73) });

    expect(invalid).toEqual({
      status: 400,
      body: { error: { code: 'validation', fields: { name: 'required', email: 'invalid_email', password: 'password_too_short' } } },
    });
    expect(long).toEqual({ status: 400, body: { error: { code: 'validation', fields: { password: 'password_too_long' } } } });
    expect(await userByEmail(email)).toBeNull();
    expect(resend.calls).toHaveLength(0);
  });
});

describe('CONTA-03: e-mail que já tem conta', () => {
  it('responde 409 email_taken sem criar outra conta', async () => {
    const email = uniqueEmail();
    await register(email);

    expect(await register(email.toUpperCase())).toEqual({ status: 409, body: { error: { code: 'email_taken' } } });
    expect(await app.db.query(USER_UID).count({ where: { email: { $eqi: email } } })).toBe(1);
  });
});

describe('CONTA-10: campos além de nome, e-mail e senha', () => {
  it('são ignorados no cadastro', async () => {
    const email = uniqueEmail();
    const publicRole = await app.db.query('plugin::users-permissions.role').findOne({ where: { type: 'public' } });
    secrets.push(email);

    const response = await post('/conta/cadastro', {
      name: 'Ana',
      email,
      password: PASSWORD,
      role: publicRole.id,
      confirmed: true,
      blocked: true,
      username: 'outra-pessoa',
      provider: 'google',
    });

    expect(response.status).toBe(200);
    const user = await userByEmail(email);
    expect(user).toMatchObject({ confirmed: false, blocked: false, username: email, provider: 'local' });
    expect(user.role.type).toBe('authenticated');
  });
});

describe('CONTA-09: confirmação com link inválido ou usado', () => {
  it('responde 400 invalid_link', async () => {
    const email = uniqueEmail();
    await register(email);
    const confirmation = linkFrom(email, CONFIRMATION_LINK);
    await post('/conta/confirmar', { confirmation });

    expect(await post('/conta/confirmar', { confirmation })).toEqual({ status: 400, body: { error: { code: 'invalid_link' } } });
    expect(await post('/conta/confirmar', { confirmation: 'qualquer-coisa' })).toEqual({
      status: 400,
      body: { error: { code: 'invalid_link' } },
    });
  });
});

describe('CONTA-13: e-mail ou senha incorretos', () => {
  it('responde 401 invalid_credentials igual para senha errada e e-mail sem conta', async () => {
    const { email } = await confirmedAccount();

    const wrong = await post('/conta/entrar', { email, password: 'senha-errada-1' });
    const unknown = await post('/conta/entrar', { email: uniqueEmail('ninguem'), password: PASSWORD });

    expect(wrong).toEqual({ status: 401, body: { error: { code: 'invalid_credentials' } } });
    expect(unknown).toEqual(wrong);
  });
});

describe('CONTA-16: limite de tentativas', () => {
  it('a sexta tentativa de login em 5 minutos responde 429', async () => {
    const email = uniqueEmail('limite');
    secrets.push(email);
    const statuses: number[] = [];

    for (let attempt = 0; attempt < 6; attempt += 1) {
      statuses.push((await post('/conta/entrar', { email, password: 'senha-errada-1' })).status);
    }

    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it('conta pelo e-mail sem diferenciar maiúsculas e espaços, e outro e-mail continua livre', async () => {
    const email = uniqueEmail('limite');
    const other = uniqueEmail('outra');
    secrets.push(email, other);

    const statuses = await sixTimes((attempt) =>
      post('/conta/entrar', { email: attempt % 2 === 0 ? ` ${email.toUpperCase()} ` : email, password: 'senha-errada-1' }),
    );

    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
    expect((await post('/conta/entrar', { email: other, password: 'senha-errada-1' })).status).toBe(401);
    expect((await post('/conta/esqueci-senha', { email })).status).toBe(200);
  });

  it('a confirmação conta por token: 6 tokens diferentes chegam à validação e o 6º uso do mesmo token responde 429', async () => {
    const different = await sixTimes((attempt) => post('/conta/confirmar', { confirmation: `token-invalido-${attempt}` }));
    const same = await sixTimes(() => post('/conta/confirmar', { confirmation: 'token-repetido' }));

    expect(different).toEqual([400, 400, 400, 400, 400, 400]);
    expect(same).toEqual([400, 400, 400, 400, 400, 429]);
  });

  it('a confirmação sem token não esgota o limite de ninguém', async () => {
    const email = uniqueEmail();
    await register(email);

    const missing = await sixTimes(() => post('/conta/confirmar', {}));

    expect(missing).toEqual([400, 400, 400, 400, 400, 400]);
    expect(await post('/conta/confirmar', { confirmation: linkFrom(email, CONFIRMATION_LINK) })).toEqual({ status: 200, body: { ok: true } });
  });

  it('a nova senha conta por código: 6 códigos diferentes chegam à validação e o 6º uso do mesmo código responde 429', async () => {
    const body = (code: string) => ({ code, password: 'senha-nova-456', passwordConfirmation: 'senha-nova-456' });

    const different = await sixTimes((attempt) => post('/conta/nova-senha', body(`codigo-invalido-${attempt}`)));
    const same = await sixTimes(() => post('/conta/nova-senha', body('codigo-repetido')));

    expect(different).toEqual([400, 400, 400, 400, 400, 400]);
    expect(same).toEqual([400, 400, 400, 400, 400, 429]);
  });

  it('a exclusão conta pela conta logada: a conta A no limite não bloqueia a conta B', async () => {
    const first = await confirmedAccount();
    const second = await confirmedAccount();
    secrets.push(first.jwt, second.jwt);

    const statuses = await sixTimes(() => post('/conta/excluir', { password: 'errada-123' }, first.jwt));

    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
    expect(await post('/conta/excluir', { password: 'errada-123' }, second.jwt)).toEqual({ status: 401, body: { error: { code: 'wrong_password' } } });
  });
});

describe('CONTA-15: reenvio da confirmação', () => {
  it('responde ok, envia para conta pendente e não envia para e-mail sem conta', async () => {
    const email = uniqueEmail();
    await register(email);
    const unknown = uniqueEmail('ninguem');
    secrets.push(unknown);

    expect(await post('/conta/reenviar-confirmacao', { email })).toEqual({ status: 200, body: { ok: true } });
    expect(await post('/conta/reenviar-confirmacao', { email: unknown })).toEqual({ status: 200, body: { ok: true } });

    expect(resend.to(email)).toHaveLength(2);
    expect(resend.to(unknown)).toHaveLength(0);
    expect(await post('/conta/confirmar', { confirmation: linkFrom(email, CONFIRMATION_LINK, 0) })).toMatchObject({ status: 400 });
    expect(await post('/conta/confirmar', { confirmation: linkFrom(email, CONFIRMATION_LINK, 1) })).toEqual({
      status: 200,
      body: { ok: true },
    });
  });
});

describe('CONTA-21 a CONTA-25: esqueci a senha', () => {
  it('link do e-mail → nova senha → entrar com a nova', async () => {
    const { email } = await confirmedAccount();
    const unknown = uniqueEmail('ninguem');
    secrets.push(unknown);

    expect(await post('/conta/esqueci-senha', { email })).toEqual({ status: 200, body: { ok: true } });
    expect(await post('/conta/esqueci-senha', { email: unknown })).toEqual({ status: 200, body: { ok: true } });
    expect(resend.to(unknown)).toHaveLength(0);
    expect(resend.to(email).at(-1)!.body).toMatchObject({ from: FROM, subject: 'Criar nova senha — Embare Pearls' });
    const code = linkFrom(email, RESET_LINK);
    const newPassword = 'senha-nova-456';
    secrets.push(newPassword);

    expect(await post('/conta/nova-senha', { code, password: newPassword, passwordConfirmation: 'outra-senha-9' })).toEqual({
      status: 400,
      body: { error: { code: 'validation', fields: { passwordConfirmation: 'passwords_differ' } } },
    });
    expect(await post('/conta/nova-senha', { code, password: newPassword, passwordConfirmation: newPassword })).toEqual({
      status: 200,
      body: { ok: true },
    });
    expect(await post('/conta/nova-senha', { code, password: newPassword, passwordConfirmation: newPassword })).toEqual({
      status: 400,
      body: { error: { code: 'invalid_link' } },
    });

    expect((await post('/conta/entrar', { email, password: newPassword })).status).toBe(200);
    expect((await post('/conta/entrar', { email, password: PASSWORD })).status).toBe(401);
  });
});

describe('CONTA-44 a CONTA-46: trocar a senha', () => {
  it('exige token', async () => {
    const response = await post('/conta/trocar-senha', { currentPassword: PASSWORD, password: 'x'.repeat(10), passwordConfirmation: 'x'.repeat(10) });

    expect([401, 403]).toContain(response.status);
  });

  it('responde os erros do design e, com sucesso, um JWT novo que funciona', async () => {
    const { email, jwt } = await confirmedAccount();
    secrets.push(jwt);
    const newPassword = 'senha-trocada-789';
    secrets.push(newPassword);

    expect(await post('/conta/trocar-senha', { currentPassword: 'errada-123', password: newPassword, passwordConfirmation: newPassword }, jwt)).toEqual({
      status: 401,
      body: { error: { code: 'wrong_password' } },
    });
    expect(await post('/conta/trocar-senha', { currentPassword: PASSWORD, password: PASSWORD, passwordConfirmation: PASSWORD }, jwt)).toEqual({
      status: 400,
      body: { error: { code: 'same_password' } },
    });
    expect(await post('/conta/trocar-senha', { currentPassword: PASSWORD, password: 'curta', passwordConfirmation: 'curta' }, jwt)).toEqual({
      status: 400,
      body: { error: { code: 'validation', fields: { password: 'password_too_short' } } },
    });

    const changed = await post('/conta/trocar-senha', { currentPassword: PASSWORD, password: newPassword, passwordConfirmation: newPassword }, jwt);

    expect(changed.status).toBe(200);
    expect(Object.keys(changed.body)).toEqual(['jwt']);
    secrets.push(changed.body.jwt);
    expect((await call('GET', '/clientes/me', undefined, changed.body.jwt)).status).toBe(200);
    expect((await post('/conta/entrar', { email, password: newPassword })).status).toBe(200);
  });
});

describe('CONTA-47 a CONTA-49 e CONTA-57: excluir a conta', () => {
  it('exige token', async () => {
    const response = await post('/conta/excluir', { password: PASSWORD });

    expect([401, 403]).toContain(response.status);
  });

  it('senha errada responde 401 wrong_password sem apagar nada', async () => {
    const { jwt, userId } = await confirmedAccount();
    secrets.push(jwt);

    expect(await post('/conta/excluir', { password: 'errada-123' }, jwt)).toEqual({ status: 401, body: { error: { code: 'wrong_password' } } });
    expect(await app.db.query(USER_UID).findOne({ where: { id: userId } })).not.toBeNull();
  });

  it('com a senha certa apaga conta e cliente, mantém o pedido sem vínculo e registra o log', async () => {
    const { email, jwt, userId } = await confirmedAccount();
    secrets.push(jwt);
    const cliente = await app.db.query(CLIENTE_UID).findOne({ where: { user: { id: userId } } });
    const order = await seedAdminOrder(app, { customerEmail: email });
    await app.db.query(ORDER_UID).update({ where: { id: order.id }, data: { cliente: cliente.id } });

    expect(await post('/conta/excluir', { password: PASSWORD }, jwt)).toEqual({ status: 200, body: { ok: true } });

    expect(await app.db.query(USER_UID).findOne({ where: { id: userId } })).toBeNull();
    expect(await app.db.query(CLIENTE_UID).findOne({ where: { id: cliente.id } })).toBeNull();
    const kept = await app.db.query(ORDER_UID).findOne({ where: { id: order.id }, populate: ['cliente'] });
    expect(kept).toMatchObject({ orderNumber: order.orderNumber, customerEmail: email });
    expect(kept.cliente).toBeNull();
    expect(logs.lines('info')).toContain(`[conta] conta ${userId} excluída`);
    expect(await post('/conta/entrar', { email, password: PASSWORD })).toEqual({ status: 401, body: { error: { code: 'invalid_credentials' } } });
    expect((await call('GET', '/clientes/me', undefined, jwt)).status).toBe(401);
  });
});

describe('CONTA-51: Resend fora do ar', () => {
  it('cadastro responde ok e a falha vira log sem dado pessoal', async () => {
    resend.fail(500);
    const email = uniqueEmail();

    expect(await register(email)).toEqual({ status: 200, body: { ok: true } });

    const user = await userByEmail(email);
    expect(logs.lines('error')).toContain(`[email] conta ${user.id}: falha ao enviar confirmação (Resend HTTP 500)`);
  });
});
