import { beforeEach, describe, expect, it } from 'vitest';
import { ChangePassword } from './change-password';
import { SamePasswordError, ValidationFailedError, WrongPasswordError } from './errors';
import { FakeSessionTokens, FakeUserAccounts } from './testing/fakes';

let users: FakeUserAccounts;
let sessions: FakeSessionTokens;
let userId: number;

const change = (input: { currentPassword?: unknown; password?: unknown; passwordConfirmation?: unknown }) =>
  new ChangePassword({ users, sessions }).execute({ userId, ...input });

beforeEach(() => {
  users = new FakeUserAccounts();
  sessions = new FakeSessionTokens();
  users.add({ email: 'bia@cliente.test', password: 'senha-da-bia-1' });
  userId = users.add({ email: 'ana@cliente.test', password: 'senha-atual-1' }).id;
});

describe('CONTA-44: senha atual certa e nova válida', () => {
  it('troca a senha e devolve um JWT novo da conta', async () => {
    await expect(
      change({ currentPassword: 'senha-atual-1', password: 'senha-nova-1', passwordConfirmation: 'senha-nova-1' }),
    ).resolves.toEqual({ jwt: `jwt-da-conta-${userId}` });

    expect(users.get(userId)?.password).toBe('senha-nova-1');
    expect(users.records[0].password).toBe('senha-da-bia-1');
    expect(sessions.issued).toEqual([userId]);
  });
});

describe('CONTA-45: senha atual errada', () => {
  it('recusa com WrongPassword sem trocar a senha nem emitir JWT', async () => {
    for (const currentPassword of ['senha-errada-1', '', undefined]) {
      await expect(
        change({ currentPassword, password: 'senha-nova-1', passwordConfirmation: 'senha-nova-1' }),
      ).rejects.toBeInstanceOf(WrongPasswordError);
    }

    expect(users.get(userId)?.password).toBe('senha-atual-1');
    expect(sessions.issued).toEqual([]);
  });
});

describe('CONTA-46: nova senha igual à atual', () => {
  it('recusa com SamePassword sem emitir JWT', async () => {
    await expect(
      change({ currentPassword: 'senha-atual-1', password: 'senha-atual-1', passwordConfirmation: 'senha-atual-1' }),
    ).rejects.toBeInstanceOf(SamePasswordError);

    expect(sessions.issued).toEqual([]);
  });
});

describe('CONTA-44: nova senha inválida', () => {
  const fieldsOf = async (input: Parameters<typeof change>[0]) => {
    const error = await change({ currentPassword: 'senha-atual-1', ...input }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ValidationFailedError);
    return (error as ValidationFailedError).fields;
  };

  it('senhas diferentes, curta ou longa → ValidationFailed sem trocar a senha', async () => {
    const short = 'a'.repeat(7);
    const long = 'a'.repeat(73);
    expect(await fieldsOf({ password: 'senha-nova-1', passwordConfirmation: 'senha-nova-2' })).toEqual({
      passwordConfirmation: 'passwords_differ',
    });
    expect(await fieldsOf({ password: short, passwordConfirmation: short })).toEqual({ password: 'password_too_short' });
    expect(await fieldsOf({ password: long, passwordConfirmation: long })).toEqual({ password: 'password_too_long' });

    expect(users.get(userId)?.password).toBe('senha-atual-1');
    expect(sessions.issued).toEqual([]);
  });

  it('aceita 8 e 72 caracteres', async () => {
    const eight = 'b'.repeat(8);
    const seventyTwo = 'c'.repeat(72);
    await change({ currentPassword: 'senha-atual-1', password: eight, passwordConfirmation: eight });
    expect(users.get(userId)?.password).toBe(eight);

    await change({ currentPassword: eight, password: seventyTwo, passwordConfirmation: seventyTwo });

    expect(users.get(userId)?.password).toBe(seventyTwo);
  });
});
