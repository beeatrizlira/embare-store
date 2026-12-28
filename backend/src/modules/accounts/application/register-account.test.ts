import { beforeEach, describe, expect, it } from 'vitest';
import { parseLinkToken } from '../domain/link-token';
import { EmailTakenError, ValidationFailedError } from './errors';
import { EmailDisabledError, EmailSendError, type AccountsConfig } from './ports';
import { RegisterAccount } from './register-account';
import {
  FakeClock,
  FakeCustomerProfiles,
  FakeEmailSender,
  FakeLogger,
  FakeSecrets,
  FakeUserAccounts,
  fakeSha256,
} from './testing/fakes';

const CONFIG: AccountsConfig = { emailFrom: 'Embare Pearls <conta@loja.test>', storePublicUrl: 'https://loja.test' };
const INPUT = { name: '  Ana Souza ', email: ' Ana@Cliente.TEST ', password: 'senha-segura-1' };
const LINK_PATTERN = /https:\/\/loja\.test\/confirmar-email\?confirmation=([^\s"<]+)/;

let users: FakeUserAccounts;
let profiles: FakeCustomerProfiles;
let sender: FakeEmailSender;
let logger: FakeLogger;
let clock: FakeClock;

const register = (input: Record<string, unknown> = INPUT) =>
  new RegisterAccount({ users, profiles, sender, logger, clock, secrets: new FakeSecrets(), config: CONFIG }).execute(input);

const sentToken = () => decodeURIComponent(LINK_PATTERN.exec(sender.sent[0].text)?.[1] ?? '');

beforeEach(() => {
  users = new FakeUserAccounts();
  profiles = new FakeCustomerProfiles();
  sender = new FakeEmailSender();
  logger = new FakeLogger();
  clock = new FakeClock();
});

describe('CONTA-01: cadastro com dados válidos', () => {
  it('cria a conta não confirmada com o e-mail normalizado e devolve o e-mail', async () => {
    await expect(register()).resolves.toEqual({ email: 'ana@cliente.test' });

    expect(users.records).toHaveLength(1);
    expect(users.records[0]).toMatchObject({ email: 'ana@cliente.test', password: 'senha-segura-1', confirmed: false, blocked: false });
  });

  it('cria a cliente com o nome sem espaços nas pontas', async () => {
    await register();

    expect(profiles.profiles.get(users.records[0].id)?.fullName).toBe('Ana Souza');
  });
});

describe('CONTA-02: e-mail de confirmação', () => {
  it('envia ao e-mail cadastrado, com o remetente configurado, o assunto e o link do site', async () => {
    await register();

    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]).toMatchObject({
      from: 'Embare Pearls <conta@loja.test>',
      to: 'ana@cliente.test',
      subject: 'Confirme seu e-mail — Embare Pearls',
    });
    expect(sender.sent[0].text).toMatch(LINK_PATTERN);
    expect(sender.sent[0].html).toMatch(LINK_PATTERN);
  });

  it('o token do link é emitido agora e vale 7 dias', async () => {
    await register();

    const token = sentToken();
    expect(token.startsWith(`${clock.now().getTime() / 1000}.`)).toBe(true);
    expect(parseLinkToken(token, clock.now(), 604800)).toEqual({ ok: true });
  });

  it('o banco guarda só o hash do token', async () => {
    await register();

    const token = sentToken();
    expect(users.records[0].confirmationTokenHash).toBe(fakeSha256(token));
    expect(JSON.stringify(users.records)).not.toContain(token);
  });

  it('registra o envio só com o id da conta', async () => {
    await register();

    expect(logger.infos).toEqual(['[email] conta 1: confirmação enviada']);
  });
});

describe('CONTA-03: e-mail que já tem conta', () => {
  it('recusa com EmailTaken, sem criar outra conta nem enviar e-mail', async () => {
    users.add({ email: 'ana@cliente.test' });

    await expect(register()).rejects.toBeInstanceOf(EmailTakenError);
    expect(users.records).toHaveLength(1);
    expect(profiles.profiles.size).toBe(0);
    expect(sender.sent).toEqual([]);
  });
});

describe('CONTA-04 a CONTA-07: dados inválidos', () => {
  it('recusa com ValidationFailed e os campos, sem criar nada nem enviar e-mail', async () => {
    const error = await register({ name: ' ', email: 'ana@', password: '1234567' }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ValidationFailedError);
    expect((error as ValidationFailedError).fields).toEqual({
      name: 'required',
      email: 'invalid_email',
      password: 'password_too_short',
    });
    expect(users.created).toEqual([]);
    expect(profiles.profiles.size).toBe(0);
    expect(sender.sent).toEqual([]);
  });

  it('senha com mais de 72 caracteres', async () => {
    const error = await register({ ...INPUT, password: 'a'.repeat(73) }).catch((caught: unknown) => caught);

    expect((error as ValidationFailedError).fields).toEqual({ password: 'password_too_long' });
  });
});

describe('CONTA-10: campos extras no cadastro', () => {
  it('ignora role, confirmed e blocked', async () => {
    await register({ ...INPUT, role: 1, confirmed: true, blocked: true, username: 'admin' });

    expect(users.created).toEqual([
      { email: 'ana@cliente.test', password: 'senha-segura-1', confirmationTokenHash: expect.any(String) },
    ]);
    expect(users.records[0]).toMatchObject({ confirmed: false, blocked: false });
  });
});

describe('CONTA-51: falha ao enviar a confirmação', () => {
  it('a conta é criada e o cadastro dá certo, com o log do motivo', async () => {
    sender.failWith(new EmailSendError(500));

    await expect(register()).resolves.toEqual({ email: 'ana@cliente.test' });
    expect(users.records).toHaveLength(1);
    expect(logger.errors).toEqual(['[email] conta 1: falha ao enviar confirmação (Resend HTTP 500)']);
  });

  it('erro que não é do Resend vira "erro inesperado"', async () => {
    sender.failWith(new Error('ana@cliente.test caiu'));

    await expect(register()).resolves.toEqual({ email: 'ana@cliente.test' });
    expect(logger.errors).toEqual(['[email] conta 1: falha ao enviar confirmação (erro inesperado)']);
  });
});

describe('CONTA-52: envio de e-mail desligado', () => {
  it('a conta é criada e o log diz que o e-mail não saiu', async () => {
    sender.failWith(new EmailDisabledError());

    await expect(register()).resolves.toEqual({ email: 'ana@cliente.test' });
    expect(users.records).toHaveLength(1);
    expect(logger.infos).toEqual([]);
    expect(logger.errors).toEqual([]);
    expect(logger.warnings).toEqual(['[email] conta 1: confirmação não enviada (envio desligado)']);
  });
});

describe('CONTA-54: logs sem dado pessoal', () => {
  it('nenhum log contém e-mail, senha, token ou hash', async () => {
    await register();
    const token = sentToken();
    sender.failWith(new Error('falhou'));
    await register({ ...INPUT, email: 'bia@cliente.test' });

    const logs = logger.allText();
    for (const secret of ['ana@cliente.test', 'bia@cliente.test', 'senha-segura-1', token, users.records[0].confirmationTokenHash as string]) {
      expect(logs).not.toContain(secret);
    }
  });
});
