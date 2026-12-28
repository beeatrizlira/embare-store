import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidCredentialsError, NotConfirmedError } from './errors';
import { LogIn } from './log-in';
import { FakeSessionTokens, FakeUserAccounts } from './testing/fakes';

let users: FakeUserAccounts;
let sessions: FakeSessionTokens;

const logIn = (email: unknown, password: unknown) => new LogIn({ users, sessions }).execute({ email, password });

beforeEach(() => {
  users = new FakeUserAccounts();
  sessions = new FakeSessionTokens();
  users.add({ email: 'ana@cliente.test', password: 'senha-certa-1', confirmed: true });
});

describe('CONTA-12: conta confirmada com a senha certa', () => {
  it('devolve o JWT da conta', async () => {
    await expect(logIn('ana@cliente.test', 'senha-certa-1')).resolves.toEqual({ jwt: 'jwt-da-conta-1' });
    expect(sessions.issued).toEqual([1]);
  });

  it('aceita o e-mail com espaços e maiúsculas', async () => {
    await expect(logIn(' Ana@Cliente.TEST ', 'senha-certa-1')).resolves.toEqual({ jwt: 'jwt-da-conta-1' });
  });
});

describe('CONTA-13: e-mail ou senha incorretos', () => {
  it('e-mail desconhecido → InvalidCredentials', async () => {
    await expect(logIn('bia@cliente.test', 'senha-certa-1')).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('senha errada → InvalidCredentials', async () => {
    await expect(logIn('ana@cliente.test', 'senha-errada-1')).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('conta bloqueada, mesmo com a senha certa → InvalidCredentials', async () => {
    users.records[0].blocked = true;

    await expect(logIn('ana@cliente.test', 'senha-certa-1')).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('e-mail ou senha ausentes → InvalidCredentials', async () => {
    await expect(logIn(undefined, 'senha-certa-1')).rejects.toBeInstanceOf(InvalidCredentialsError);
    await expect(logIn('ana@cliente.test', undefined)).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('nenhuma falha emite JWT', async () => {
    await logIn('ana@cliente.test', 'senha-errada-1').catch(() => undefined);
    expect(sessions.issued).toEqual([]);
  });
});

describe('CONTA-14: conta não confirmada', () => {
  beforeEach(() => {
    users.records[0].confirmed = false;
  });

  it('com a senha certa → NotConfirmed, sem JWT', async () => {
    await expect(logIn('ana@cliente.test', 'senha-certa-1')).rejects.toBeInstanceOf(NotConfirmedError);
    expect(sessions.issued).toEqual([]);
  });

  it('com a senha errada → InvalidCredentials', async () => {
    await expect(logIn('ana@cliente.test', 'senha-errada-1')).rejects.toBeInstanceOf(InvalidCredentialsError);
  });
});
