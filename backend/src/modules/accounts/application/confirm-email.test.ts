import { beforeEach, describe, expect, it } from 'vitest';
import { createLinkToken } from '../domain/link-token';
import { ConfirmEmail } from './confirm-email';
import { InvalidLinkError } from './errors';
import { FakeClock, FakeSecrets, FakeUserAccounts, fakeSha256 } from './testing/fakes';

const SEVEN_DAYS = 7 * 24 * 3600;

let users: FakeUserAccounts;
let clock: FakeClock;
let token: string;

const confirm = (value: unknown) => new ConfirmEmail({ users, clock, secrets: new FakeSecrets() }).execute(value);

beforeEach(() => {
  users = new FakeUserAccounts();
  clock = new FakeClock();
  token = createLinkToken('ab12cd34', clock.now());
  users.add({ email: 'ana@cliente.test', confirmed: false, confirmationTokenHash: fakeSha256(token) });
});

describe('CONTA-08: token válido', () => {
  it('confirma a conta e apaga o hash', async () => {
    await expect(confirm(token)).resolves.toBeUndefined();

    expect(users.records[0]).toMatchObject({ confirmed: true, confirmationTokenHash: null });
  });

  it('aceita no último segundo dos 7 dias', async () => {
    clock.advance(SEVEN_DAYS);

    await confirm(token);

    expect(users.records[0].confirmed).toBe(true);
  });
});

describe('CONTA-09: token inválido, usado ou vencido', () => {
  it('segundo uso → InvalidLink', async () => {
    await confirm(token);

    await expect(confirm(token)).rejects.toBeInstanceOf(InvalidLinkError);
  });

  it('com mais de 7 dias → InvalidLink sem confirmar', async () => {
    clock.advance(SEVEN_DAYS + 1);

    await expect(confirm(token)).rejects.toBeInstanceOf(InvalidLinkError);
    expect(users.records[0]).toMatchObject({ confirmed: false, confirmationTokenHash: fakeSha256(token) });
  });

  it('token desconhecido → InvalidLink', async () => {
    await expect(confirm(createLinkToken('ffff0000', clock.now()))).rejects.toBeInstanceOf(InvalidLinkError);
    expect(users.records[0].confirmed).toBe(false);
  });

  it('token com a data alterada → InvalidLink', async () => {
    const [, random] = token.split('.');
    clock.advance(SEVEN_DAYS + 10);
    const forged = `${clock.now().getTime() / 1000}.${random}`;

    await expect(confirm(forged)).rejects.toBeInstanceOf(InvalidLinkError);
    expect(users.records[0].confirmed).toBe(false);
  });

  it('token ausente ou malformado → InvalidLink', async () => {
    for (const bad of [undefined, '', 'nao-e-token', 123]) {
      await expect(confirm(bad)).rejects.toBeInstanceOf(InvalidLinkError);
    }
    expect(users.records[0].confirmed).toBe(false);
  });
});
