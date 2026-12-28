import { beforeEach, describe, expect, it } from 'vitest';
import { createLinkToken } from '../domain/link-token';
import { InvalidLinkError, ValidationFailedError } from './errors';
import { ResetPassword } from './reset-password';
import { FakeClock, FakeSecrets, FakeUserAccounts, fakeSha256 } from './testing/fakes';

const HOUR = 3600;

let users: FakeUserAccounts;
let clock: FakeClock;
let code: string;

const reset = (input: { code?: unknown; password?: unknown; passwordConfirmation?: unknown }) =>
  new ResetPassword({ users, clock, secrets: new FakeSecrets() }).execute(input);

const valid = () => ({ code, password: 'senha-nova-1', passwordConfirmation: 'senha-nova-1' });

beforeEach(() => {
  users = new FakeUserAccounts();
  clock = new FakeClock();
  code = createLinkToken('c0dec0de', clock.now());
  users.add({ email: 'ana@cliente.test', password: 'senha-antiga-1', confirmed: true, resetTokenHash: fakeSha256(code) });
});

describe('CONTA-23: código válido', () => {
  it('troca a senha e apaga o hash', async () => {
    await expect(reset(valid())).resolves.toBeUndefined();

    expect(users.records[0]).toMatchObject({ password: 'senha-nova-1', resetTokenHash: null });
  });

  it('aceita no último segundo de 1 hora', async () => {
    clock.advance(HOUR);

    await reset(valid());

    expect(users.records[0].password).toBe('senha-nova-1');
  });

  it('não confirma a conta', async () => {
    users.records[0].confirmed = false;

    await reset(valid());

    expect(users.records[0]).toMatchObject({ password: 'senha-nova-1', confirmed: false });
  });
});

describe('CONTA-24: código inválido, usado ou vencido', () => {
  it('segundo uso → InvalidLink sem trocar a senha', async () => {
    await reset(valid());

    await expect(reset({ ...valid(), password: 'outra-senha-2', passwordConfirmation: 'outra-senha-2' })).rejects.toBeInstanceOf(
      InvalidLinkError,
    );
    expect(users.records[0].password).toBe('senha-nova-1');
  });

  it('com mais de 1 hora → InvalidLink sem trocar a senha', async () => {
    clock.advance(HOUR + 1);

    await expect(reset(valid())).rejects.toBeInstanceOf(InvalidLinkError);
    expect(users.records[0]).toMatchObject({ password: 'senha-antiga-1', resetTokenHash: fakeSha256(code) });
  });

  it('código desconhecido → InvalidLink sem trocar a senha', async () => {
    await expect(reset({ ...valid(), code: createLinkToken('ffff0000', clock.now()) })).rejects.toBeInstanceOf(InvalidLinkError);
    expect(users.records[0].password).toBe('senha-antiga-1');
  });

  it('código ausente ou malformado → InvalidLink', async () => {
    for (const bad of [undefined, '', 'nao-e-codigo']) {
      await expect(reset({ ...valid(), code: bad })).rejects.toBeInstanceOf(InvalidLinkError);
    }
    expect(users.records[0].password).toBe('senha-antiga-1');
  });
});

describe('CONTA-25 e CONTA-23: senha nova inválida', () => {
  const fieldsOf = async (input: Parameters<typeof reset>[0]) => {
    const error = await reset(input).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ValidationFailedError);
    return (error as ValidationFailedError).fields;
  };

  it('senhas diferentes → ValidationFailed sem consumir o código', async () => {
    expect(await fieldsOf({ ...valid(), passwordConfirmation: 'senha-nova-2' })).toEqual({ passwordConfirmation: 'passwords_differ' });
    expect(users.records[0]).toMatchObject({ password: 'senha-antiga-1', resetTokenHash: fakeSha256(code) });
  });

  it('senha com 7 ou 73 caracteres → ValidationFailed sem consumir o código', async () => {
    const short = 'a'.repeat(7);
    const long = 'a'.repeat(73);
    expect(await fieldsOf({ code, password: short, passwordConfirmation: short })).toEqual({ password: 'password_too_short' });
    expect(await fieldsOf({ code, password: long, passwordConfirmation: long })).toEqual({ password: 'password_too_long' });
    expect(users.records[0]).toMatchObject({ password: 'senha-antiga-1', resetTokenHash: fakeSha256(code) });
  });

  it('depois de corrigir a senha, o mesmo código ainda vale', async () => {
    await reset({ ...valid(), passwordConfirmation: 'errada-123' }).catch(() => undefined);

    await reset(valid());

    expect(users.records[0].password).toBe('senha-nova-1');
  });
});
