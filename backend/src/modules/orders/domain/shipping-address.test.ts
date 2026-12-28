import { describe, expect, it } from 'vitest';
import { formatAddressLines } from './shipping-address';

const RECIPIENT = {
  name: 'Maria Silva',
  cpf: '12345678909',
  email: 'maria@exemplo.com',
  phone: '11987654321',
  zipcode: '01001000',
  street: 'Rua das Flores',
  number: '123',
  complement: 'Apto 45',
  neighborhood: 'Centro',
  city: 'São Paulo',
  state: 'SP',
};

describe('PED-13: endereço em linhas', () => {
  it('formata o endereço completo em quatro linhas', () => {
    expect(formatAddressLines(RECIPIENT)).toEqual([
      'Maria Silva',
      'Rua das Flores, 123 - Apto 45',
      'Centro - São Paulo/SP',
      'CEP 01001-000',
    ]);
  });

  it('sem complemento, a segunda linha termina no número', () => {
    expect(formatAddressLines({ ...RECIPIENT, complement: '' })[1]).toBe('Rua das Flores, 123');
    expect(formatAddressLines({ ...RECIPIENT, complement: undefined })[1]).toBe('Rua das Flores, 123');
  });

  it('formata o CEP já com hífen ou espaços', () => {
    expect(formatAddressLines({ ...RECIPIENT, zipcode: ' 01001-000 ' })[3]).toBe('CEP 01001-000');
  });

  it('endereço ausente ou inválido vira lista vazia', () => {
    expect(formatAddressLines(null)).toEqual([]);
    expect(formatAddressLines(undefined)).toEqual([]);
    expect(formatAddressLines('Rua A')).toEqual([]);
  });

  it('campos vazios não geram separadores soltos nem linhas vazias', () => {
    expect(
      formatAddressLines({ name: 'Maria Silva', street: 'Rua das Flores', number: '', neighborhood: '', city: 'Recife', state: '' }),
    ).toEqual(['Maria Silva', 'Rua das Flores', 'Recife']);
  });
});

describe('PED-15: endereço sem dados sensíveis', () => {
  it('nenhuma linha contém o CPF, o telefone nem o e-mail', () => {
    const text = formatAddressLines(RECIPIENT).join('\n');
    expect(text).not.toContain(RECIPIENT.cpf);
    expect(text).not.toContain(RECIPIENT.phone);
    expect(text).not.toContain(RECIPIENT.email);
  });
});
