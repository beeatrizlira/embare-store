import { beforeEach, describe, expect, it } from 'vitest';
import { parseLinkToken } from '../domain/link-token';
import { EmailSendError, type AccountsConfig } from './ports';
import { RequestPasswordReset } from './request-password-reset';
import { FakeClock, FakeEmailSender, FakeLogger, FakeSecrets, FakeUserAccounts, fakeSha256 } from './testing/fakes';

const CONFIG: AccountsConfig = { emailFrom: 'Embare Pearls <conta@loja.test>', storePublicUrl: 'https://loja.test' };
const LINK_PATTERN = /https:\/\/loja\.test\/redefinir-senha\?code=([^\s"<]+)/;

let users: FakeUserAccounts;
let sender: FakeEmailSender;
let logger: FakeLogger;
let clock: FakeClock;

const request = (email: unknown) =>
  new RequestPasswordReset({ users, sender, logger, clock, secrets: new FakeSecrets(), config: CONFIG }).execute(email);

const sentCode = () => decodeURIComponent(LINK_PATTERN.exec(sender.sent[0].text)?.[1] ?? '');

beforeEach(() => {
  users = new FakeUserAccounts();
  sender = new FakeEmailSender();
  logger = new FakeLogger();
  clock = new FakeClock();
  users.add({ email: 'ana@cliente.test' });
});

describe('CONTA-22: conta existente', () => {
  it('recebe o e-mail de nova senha com o link do site', async () => {
    await expect(request(' Ana@Cliente.test ')).resolves.toBeUndefined();

    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]).toMatchObject({
      from: 'Embare Pearls <conta@loja.test>',
      to: 'ana@cliente.test',
      subject: 'Criar nova senha — Embare Pearls',
    });
    expect(sender.sent[0].text).toMatch(LINK_PATTERN);
    expect(sender.sent[0].html).toMatch(LINK_PATTERN);
    expect(logger.infos).toEqual(['[email] conta 1: nova senha enviada']);
  });

  it('grava só o hash do código, emitido agora', async () => {
    await request('ana@cliente.test');

    const code = sentCode();
    expect(parseLinkToken(code, clock.now(), 3600)).toEqual({ ok: true });
    expect(users.records[0].resetTokenHash).toBe(fakeSha256(code));
    expect(JSON.stringify(users.records)).not.toContain(code);
  });

  it('conta não confirmada também recebe', async () => {
    users.records[0].confirmed = false;

    await request('ana@cliente.test');

    expect(sender.sent).toHaveLength(1);
  });
});

describe('CONTA-21: sem conta que possa receber', () => {
  it.each([
    ['inexistente', 'bia@cliente.test'],
    ['com e-mail inválido', 'nao-e-email'],
  ])('conta %s → sucesso sem e-mail e sem gravar nada', async (_case, email) => {
    await expect(request(email)).resolves.toBeUndefined();
    expect(sender.sent).toEqual([]);
    expect(users.records[0].resetTokenHash).toBeNull();
  });

  it('conta bloqueada → sucesso sem e-mail e sem gravar nada', async () => {
    users.records[0].blocked = true;

    await expect(request('ana@cliente.test')).resolves.toBeUndefined();
    expect(sender.sent).toEqual([]);
    expect(users.records[0].resetTokenHash).toBeNull();
  });
});

describe('CONTA-51: falha ao enviar a nova senha', () => {
  it('vira log com o motivo e o pedido dá certo', async () => {
    sender.failWith(new EmailSendError(422));

    await expect(request('ana@cliente.test')).resolves.toBeUndefined();
    expect(logger.errors).toEqual(['[email] conta 1: falha ao enviar nova senha (Resend HTTP 422)']);
  });

  it('erro inesperado', async () => {
    sender.failWith(new TypeError('fetch failed'));

    await expect(request('ana@cliente.test')).resolves.toBeUndefined();
    expect(logger.errors).toEqual(['[email] conta 1: falha ao enviar nova senha (erro inesperado)']);
  });
});

describe('CONTA-54: logs sem dado pessoal', () => {
  it('nenhum log contém o e-mail ou o código', async () => {
    await request('ana@cliente.test');

    expect(logger.allText()).not.toContain('ana@cliente.test');
    expect(logger.allText()).not.toContain(sentCode());
  });
});
