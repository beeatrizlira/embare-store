import { describe, expect, it } from 'vitest';
import { BRAZILIAN_STATES, validateProfile } from './profile';

const ADDRESS = {
  zipcode: '01001-000',
  street: 'Rua das Flores',
  number: '123',
  complement: 'Apto 45',
  neighborhood: 'Centro',
  city: 'São Paulo',
  state: 'SP',
};

const INPUT = {
  fullName: ' Ana Souza ',
  phone: '(11) 98765-4321',
  cpf: '529.982.247-25',
  shippingAddress: ADDRESS,
};

const errorsOf = (input: unknown) => {
  const result = validateProfile(input);
  return result.ok ? {} : result.errors;
};

describe('validateProfile: dados válidos', () => {
  it('devolve o perfil normalizado, com só dígitos em CPF, telefone e CEP', () => {
    expect(validateProfile(INPUT)).toEqual({
      ok: true,
      profile: {
        fullName: 'Ana Souza',
        phone: '11987654321',
        cpf: '52998224725',
        shippingAddress: {
          zipcode: '01001000',
          street: 'Rua das Flores',
          number: '123',
          complement: 'Apto 45',
          neighborhood: 'Centro',
          city: 'São Paulo',
          state: 'SP',
        },
      },
    });
  });

  it('aceita complemento vazio ou ausente', () => {
    const empty = validateProfile({ ...INPUT, shippingAddress: { ...ADDRESS, complement: '' } });
    const missing = validateProfile({ ...INPUT, shippingAddress: { ...ADDRESS, complement: undefined } });
    expect(empty.ok && empty.profile.shippingAddress?.complement).toBe('');
    expect(missing.ok && missing.profile.shippingAddress?.complement).toBe('');
  });

  it('aceita UF em minúsculas e grava em maiúsculas', () => {
    const result = validateProfile({ ...INPUT, shippingAddress: { ...ADDRESS, state: ' rj ' } });
    expect(result.ok && result.profile.shippingAddress?.state).toBe('RJ');
  });
});

describe('CONTA-40: CPF', () => {
  it('recusa dígito verificador errado', () => {
    expect(errorsOf({ ...INPUT, cpf: '529.982.247-24' })).toEqual({ cpf: 'invalid_cpf' });
    expect(errorsOf({ ...INPUT, cpf: '529.982.247-15' })).toEqual({ cpf: 'invalid_cpf' });
  });

  it('recusa CPF de dígitos repetidos', () => {
    expect(errorsOf({ ...INPUT, cpf: '111.111.111-11' })).toEqual({ cpf: 'invalid_cpf' });
  });

  it('recusa CPF sem 11 dígitos e exige o campo', () => {
    expect(errorsOf({ ...INPUT, cpf: '5299822472' })).toEqual({ cpf: 'invalid_cpf' });
    expect(errorsOf({ ...INPUT, cpf: '' })).toEqual({ cpf: 'required' });
  });
});

describe('CONTA-40: telefone', () => {
  it('aceita 10 e 11 dígitos', () => {
    expect(errorsOf({ ...INPUT, phone: '(11) 3456-7890' })).toEqual({});
    expect(errorsOf({ ...INPUT, phone: '11987654321' })).toEqual({});
  });

  it('recusa 9 e 12 dígitos', () => {
    expect(errorsOf({ ...INPUT, phone: '113456789' })).toEqual({ phone: 'invalid_phone' });
    expect(errorsOf({ ...INPUT, phone: '119876543210' })).toEqual({ phone: 'invalid_phone' });
  });

  it('exige o telefone', () => {
    expect(errorsOf({ ...INPUT, phone: '  ' })).toEqual({ phone: 'required' });
  });
});

describe('CONTA-40: nome', () => {
  it('exige o nome', () => {
    expect(errorsOf({ ...INPUT, fullName: '   ' })).toEqual({ fullName: 'required' });
  });
});

describe('CONTA-42: endereço', () => {
  it('recusa CEP sem 8 dígitos', () => {
    expect(errorsOf({ ...INPUT, shippingAddress: { ...ADDRESS, zipcode: '0100100' } })).toEqual({ zipcode: 'invalid_zipcode' });
    expect(errorsOf({ ...INPUT, shippingAddress: { ...ADDRESS, zipcode: '010010000' } })).toEqual({ zipcode: 'invalid_zipcode' });
  });

  it('recusa UF fora das 27 siglas', () => {
    expect(errorsOf({ ...INPUT, shippingAddress: { ...ADDRESS, state: 'XX' } })).toEqual({ state: 'invalid_state' });
    expect(errorsOf({ ...INPUT, shippingAddress: { ...ADDRESS, state: 'São Paulo' } })).toEqual({ state: 'invalid_state' });
  });

  it('as 27 siglas', () => {
    expect([...BRAZILIAN_STATES].sort()).toEqual(
      ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'],
    );
  });

  it.each(['zipcode', 'street', 'number', 'neighborhood', 'city', 'state'] as const)('recusa %s vazio', (field) => {
    expect(errorsOf({ ...INPUT, shippingAddress: { ...ADDRESS, [field]: ' ' } })).toEqual({ [field]: 'required' });
  });

  it('recusa campo faltando', () => {
    const { street: _street, ...withoutStreet } = ADDRESS;
    expect(errorsOf({ ...INPUT, shippingAddress: withoutStreet })).toEqual({ street: 'required' });
  });

  it('exige o endereço', () => {
    expect(errorsOf({ ...INPUT, shippingAddress: null })).toEqual({ shippingAddress: 'required' });
    expect(errorsOf({ ...INPUT, shippingAddress: 'Rua das Flores, 123' })).toEqual({ shippingAddress: 'required' });
  });
});

describe('entrada que não é objeto', () => {
  it('recusa com todos os campos obrigatórios', () => {
    expect(errorsOf(null)).toEqual({ fullName: 'required', phone: 'required', cpf: 'required', shippingAddress: 'required' });
  });
});
