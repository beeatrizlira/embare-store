import { beforeEach, describe, expect, it } from 'vitest';
import { createLinkToken } from '../domain/link-token';
import { ConfirmEmail } from './confirm-email';
import { InvalidLinkError } from './errors';
import { EmailSendError, type AccountsConfig } from './ports';
import { ResendConfirmation } from './resend-confirmation';
import { FakeClock, FakeEmailSender, FakeLogger, FakeSecrets, FakeUserAccounts, fakeSha256 } from './testing/fakes';

const CONFIG: AccountsConfig = { emailFrom: 'Embare Pearls <conta@loja.test>', storePublicUrl: 'https://loja.test' };
const LINK_PATTERN = /https:\/\/loja\.test\/confirmar-email\?confirmation=([^\s"<]+)/;

let users: FakeUserAccounts;
let sender: FakeEmailSender;
let logger: FakeLogger;
let clock: FakeClock;
let secrets: FakeSecrets;
let oldToken: string;

const resend = (email: unknown) => new ResendConfirmation({ users, sender, logger, clock, secrets, config: CONFIG }).execute(email);
const confirm = (token: string) => new ConfirmEmail({ users, clock, secrets }).execute(token);

beforeEach(() => {
  users = new FakeUserAccounts();
  sender = new FakeEmailSender();
  logger = new FakeLogger();
  clock = new FakeClock();
  secrets = new FakeSecrets();
  oldToken = createLinkToken('0ld0ld', clock.now());
  users.add({ email: 'ana@cliente.test', confirmed: false, confirmationTokenHash: fakeSha256(oldToken) });
});

describe('CONTA-15: conta pendente', () => {
  it('recebe um novo e-mail de confirmação', async () => {
    await expect(resend(' ANA@cliente.test ')).resolves.toBeUndefined();

    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]).toMatchObject({
      from: 'Embare Pearls <conta@loja.test>',
      to: 'ana@cliente.test',
      subject: 'Confirme seu e-mail — Embare Pearls',
    });
    expect(sender.sent[0].text).toMatch(LINK_PATTERN);
    expect(logger.infos).toEqual(['[email] conta 1: confirmação enviada']);
  });

  it('o novo link confirma a conta e o antigo deixa de valer', async () => {
    await resend('ana@cliente.test');
    const newToken = decodeURIComponent(LINK_PATTERN.exec(sender.sent[0].text)?.[1] ?? '');

    expect(users.records[0].confirmationTokenHash).toBe(fakeSha256(newToken));
    await expect(confirm(oldToken)).rejects.toBeInstanceOf(InvalidLinkError);
    await confirm(newToken);
    expect(users.records[0].confirmed).toBe(true);
  });
});

describe('CONTA-15: sem conta pendente', () => {
  it.each([
    ['inexistente', 'bia@cliente.test'],
    ['com e-mail inválido', 'nao-e-email'],
  ])('conta %s → sucesso sem e-mail', async (_case, email) => {
    await expect(resend(email)).resolves.toBeUndefined();
    expect(sender.sent).toEqual([]);
    expect(users.records[0].confirmationTokenHash).toBe(fakeSha256(oldToken));
  });

  it('conta confirmada → sucesso sem e-mail e sem gravar hash', async () => {
    users.records[0].confirmed = true;
    users.records[0].confirmationTokenHash = null;

    await expect(resend('ana@cliente.test')).resolves.toBeUndefined();
    expect(sender.sent).toEqual([]);
    expect(users.records[0].confirmationTokenHash).toBeNull();
  });

  it('conta bloqueada → sucesso sem e-mail e sem trocar o hash', async () => {
    users.records[0].blocked = true;

    await expect(resend('ana@cliente.test')).resolves.toBeUndefined();
    expect(sender.sent).toEqual([]);
    expect(users.records[0].confirmationTokenHash).toBe(fakeSha256(oldToken));
  });
});

describe('CONTA-51: falha ao reenviar', () => {
  it('vira log com o motivo e o reenvio dá certo', async () => {
    sender.failWith(new EmailSendError(null));

    await expect(resend('ana@cliente.test')).resolves.toBeUndefined();
    expect(logger.errors).toEqual(['[email] conta 1: falha ao enviar confirmação (Resend sem resposta)']);
    expect(logger.allText()).not.toContain('ana@cliente.test');
  });
});
