import { describe, expect, it } from 'vitest';
import { GENERIC_ERROR_MESSAGE, GENERIC_FIELD_MESSAGE, errorMessage, fieldMessage } from './messages';

describe('errorMessage', () => {
  it.each([
    ['email_taken', 'Já existe uma conta com este e-mail.'],
    ['invalid_credentials', 'E-mail ou senha incorretos.'],
    ['not_confirmed', 'Confirme seu e-mail para entrar.'],
    ['rate_limited', 'Muitas tentativas. Tente de novo em alguns minutos.'],
    ['same_password', 'A nova senha precisa ser diferente da atual.'],
    ['cpf_taken', 'Este CPF já está em outra conta.'],
    ['not_found', 'Pedido não encontrado.'],
    ['unavailable', 'Não foi possível falar com a loja agora. Tente de novo.'],
  ])('%s → texto da spec', (code, text) => {
    expect(errorMessage(code)).toBe(text);
  });

  it('invalid_link tem um texto na confirmação e outro na nova senha', () => {
    expect(errorMessage('invalid_link', 'confirmation')).toBe('Link de confirmação inválido ou já usado.');
    expect(errorMessage('invalid_link', 'reset')).toBe('Link inválido ou já usado. Peça um novo.');
  });

  it('wrong_password tem um texto em trocar senha e outro em excluir conta', () => {
    expect(errorMessage('wrong_password', 'changePassword')).toBe('Senha atual incorreta.');
    expect(errorMessage('wrong_password', 'deleteAccount')).toBe('Senha incorreta.');
  });

  it('código desconhecido ou ausente → mensagem genérica', () => {
    expect(errorMessage('boom')).toBe(GENERIC_ERROR_MESSAGE);
    expect(errorMessage(undefined)).toBe(GENERIC_ERROR_MESSAGE);
    expect(GENERIC_ERROR_MESSAGE).toBe('Não foi possível concluir agora. Tente de novo.');
  });
});

describe('fieldMessage', () => {
  it.each([
    ['name', 'required', 'Informe seu nome.'],
    ['email', 'invalid_email', 'Informe um e-mail válido.'],
    ['email', 'required', 'Informe um e-mail válido.'],
    ['password', 'password_too_short', 'A senha precisa ter pelo menos 8 caracteres.'],
    ['password', 'password_too_long', 'A senha pode ter no máximo 72 caracteres.'],
    ['passwordConfirmation', 'passwords_differ', 'As senhas não são iguais.'],
  ])('%s %s → texto da spec', (field, code, text) => {
    expect(fieldMessage(field, code)).toBe(text);
  });

  it.each([
    ['fullName', 'required', 'Informe seu nome completo.'],
    ['phone', 'required', 'Informe um telefone valido com DDD.'],
    ['phone', 'invalid_phone', 'Informe um telefone valido com DDD.'],
    ['cpf', 'required', 'Informe um CPF valido.'],
    ['cpf', 'invalid_cpf', 'Informe um CPF valido.'],
    ['zipcode', 'required', 'Informe um CEP valido.'],
    ['zipcode', 'invalid_zipcode', 'Informe um CEP valido.'],
    ['street', 'required', 'Informe o logradouro.'],
    ['number', 'required', 'Informe o numero.'],
    ['neighborhood', 'required', 'Informe o bairro.'],
    ['city', 'required', 'Informe a cidade.'],
    ['state', 'required', 'Informe a UF com 2 letras.'],
    ['state', 'invalid_state', 'Informe a UF com 2 letras.'],
  ])('%s %s → mesmo texto do formulário do carrinho', (field, code, text) => {
    expect(fieldMessage(field, code)).toBe(text);
  });

  it('código desconhecido → mensagem genérica do campo', () => {
    expect(fieldMessage('email', 'boom')).toBe(GENERIC_FIELD_MESSAGE);
    expect(GENERIC_FIELD_MESSAGE).toBe('Confira este campo.');
  });
});
