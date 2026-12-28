import { describe, expect, it } from 'vitest';
import { normalizeEmail, validateNewPassword, validateRegistration } from './credentials';

const VALID = { name: 'Ana Souza', email: 'ana@cliente.test', password: 'senha-segura' };

describe('CONTA-06: normalizeEmail', () => {
  it('tira os espaços e passa para minúsculas', () => {
    expect(normalizeEmail('  Ana.Souza@Cliente.TEST ')).toBe('ana.souza@cliente.test');
  });

  it('recusa formato inválido', () => {
    expect(normalizeEmail('ana.cliente.test')).toBeNull();
    expect(normalizeEmail('ana@cliente')).toBeNull();
    expect(normalizeEmail('ana @cliente.test')).toBeNull();
    expect(normalizeEmail('')).toBeNull();
    expect(normalizeEmail(42)).toBeNull();
  });
});

describe('validateRegistration', () => {
  it('dados válidos não têm erro', () => {
    expect(validateRegistration(VALID)).toEqual({});
  });

  it('CONTA-07: nome vazio ou só com espaços é obrigatório', () => {
    expect(validateRegistration({ ...VALID, name: '' })).toEqual({ name: 'required' });
    expect(validateRegistration({ ...VALID, name: '   ' })).toEqual({ name: 'required' });
    expect(validateRegistration({ ...VALID, name: undefined })).toEqual({ name: 'required' });
  });

  it('CONTA-06: e-mail com formato inválido', () => {
    expect(validateRegistration({ ...VALID, email: 'ana@' })).toEqual({ email: 'invalid_email' });
  });

  it('CONTA-06: e-mail com espaços e maiúsculas é aceito', () => {
    expect(validateRegistration({ ...VALID, email: ' ANA@Cliente.test ' })).toEqual({});
  });

  it('e-mail vazio é obrigatório', () => {
    expect(validateRegistration({ ...VALID, email: '  ' })).toEqual({ email: 'required' });
  });

  it('CONTA-04: senha com 7 caracteres é curta; com 8 é válida', () => {
    expect(validateRegistration({ ...VALID, password: 'a'.repeat(7) })).toEqual({ password: 'password_too_short' });
    expect(validateRegistration({ ...VALID, password: 'a'.repeat(8) })).toEqual({});
  });

  it('CONTA-05: senha com 72 caracteres é válida; com 73 é longa', () => {
    expect(validateRegistration({ ...VALID, password: 'a'.repeat(72) })).toEqual({});
    expect(validateRegistration({ ...VALID, password: 'a'.repeat(73) })).toEqual({ password: 'password_too_long' });
  });

  it('CONTA-05: senha com 72 caracteres e mais de 72 bytes em UTF-8 é longa', () => {
    expect(validateRegistration({ ...VALID, password: 'é'.repeat(72) })).toEqual({ password: 'password_too_long' });
    expect(validateRegistration({ ...VALID, password: 'é'.repeat(36) })).toEqual({});
  });

  it('senha vazia é obrigatória', () => {
    expect(validateRegistration({ ...VALID, password: '' })).toEqual({ password: 'required' });
  });

  it('junta os erros de todos os campos', () => {
    expect(validateRegistration({ name: ' ', email: 'x', password: '123' })).toEqual({
      name: 'required',
      email: 'invalid_email',
      password: 'password_too_short',
    });
  });
});

describe('validateNewPassword', () => {
  it('mesma senha válida duas vezes não tem erro', () => {
    expect(validateNewPassword('senha-nova-1', 'senha-nova-1')).toEqual({});
  });

  it('CONTA-25: confirmação diferente', () => {
    expect(validateNewPassword('senha-nova-1', 'senha-nova-2')).toEqual({ passwordConfirmation: 'passwords_differ' });
  });

  it('CONTA-23: aplica os limites de 8 a 72 caracteres e 72 bytes', () => {
    expect(validateNewPassword('a'.repeat(7), 'a'.repeat(7))).toEqual({ password: 'password_too_short' });
    expect(validateNewPassword('a'.repeat(8), 'a'.repeat(8))).toEqual({});
    expect(validateNewPassword('a'.repeat(72), 'a'.repeat(72))).toEqual({});
    expect(validateNewPassword('a'.repeat(73), 'a'.repeat(73))).toEqual({ password: 'password_too_long' });
    expect(validateNewPassword('é'.repeat(72), 'é'.repeat(72))).toEqual({ password: 'password_too_long' });
  });

  it('confirmação vazia é obrigatória', () => {
    expect(validateNewPassword('senha-nova-1', '')).toEqual({ passwordConfirmation: 'required' });
  });
});
