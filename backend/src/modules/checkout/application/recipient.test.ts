import { describe, expect, it } from 'vitest';
import { InvalidCheckoutInputError } from '../domain/errors';
import { normalizeRecipient } from './recipient';

const VALID = {
  name: '  Maria Silva ',
  cpf: '123.456.789-09',
  email: 'Maria@Exemplo.com ',
  phone: '(11) 99999-9999',
  zipcode: '01001-000',
  street: 'Rua A',
  number: '10',
  complement: 'Apto 2',
  neighborhood: 'Centro',
  city: 'Sao Paulo',
  state: 'sp',
};

describe('normalizeRecipient', () => {
  it('normaliza texto, digitos, e-mail e UF', () => {
    expect(normalizeRecipient(VALID, 'fallback@exemplo.com')).toEqual({
      name: 'Maria Silva',
      cpf: '12345678909',
      email: 'maria@exemplo.com',
      phone: '11999999999',
      zipcode: '01001000',
      street: 'Rua A',
      number: '10',
      complement: 'Apto 2',
      neighborhood: 'Centro',
      city: 'Sao Paulo',
      state: 'SP',
    });
  });

  it('usa o e-mail do checkout quando o destinatario nao informa', () => {
    expect(normalizeRecipient({ ...VALID, email: '' }, 'fallback@exemplo.com').email).toBe(
      'fallback@exemplo.com',
    );
  });

  it('limita campos de texto a 120 caracteres', () => {
    expect(normalizeRecipient({ ...VALID, street: 'x'.repeat(300) }, '').street).toHaveLength(120);
  });

  it.each(['name', 'cpf', 'phone', 'zipcode', 'street', 'number', 'neighborhood', 'city', 'state'])(
    'recusa destinatario sem %s',
    (field) => {
      expect(() => normalizeRecipient({ ...VALID, [field]: '' }, 'fallback@exemplo.com')).toThrow(
        new InvalidCheckoutInputError(
          'Preencha nome, CPF, telefone, e-mail e o endereco completo para a entrega.',
        ),
      );
    },
  );

  it('recusa destinatario que nao e objeto', () => {
    expect(() => normalizeRecipient('rua a', 'fallback@exemplo.com')).toThrow(InvalidCheckoutInputError);
  });
});
