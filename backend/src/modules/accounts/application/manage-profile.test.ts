import { beforeEach, describe, expect, it } from 'vitest';
import { CpfTakenError, ValidationFailedError } from './errors';
import { GetProfile, UpdateProfile } from './manage-profile';
import { FakeCustomerProfiles } from './testing/fakes';

const ACCOUNT = { userId: 7, email: 'ana@cliente.test' };

const ADDRESS = {
  zipcode: '01001-000',
  street: ' Praça da Sé ',
  number: '100',
  complement: 'Apto 4',
  neighborhood: 'Sé',
  city: 'São Paulo',
  state: 'sp',
};

const VALID = {
  fullName: ' Ana Souza ',
  phone: '(11) 98888-7777',
  cpf: '529.982.247-25',
  shippingAddress: ADDRESS,
};

const NORMALIZED = {
  fullName: 'Ana Souza',
  phone: '11988887777',
  cpf: '52998224725',
  shippingAddress: {
    zipcode: '01001000',
    street: 'Praça da Sé',
    number: '100',
    complement: 'Apto 4',
    neighborhood: 'Sé',
    city: 'São Paulo',
    state: 'SP',
  },
};

let profiles: FakeCustomerProfiles;

const update = (data: unknown) => new UpdateProfile({ profiles }).execute({ ...ACCOUNT, data });

beforeEach(() => {
  profiles = new FakeCustomerProfiles();
});

describe('CONTA-34 e CONTA-43: perfil da conta', () => {
  it('devolve os dados salvos com o e-mail da conta', async () => {
    profiles.profiles.set(7, { ...NORMALIZED });

    await expect(new GetProfile({ profiles }).execute(ACCOUNT)).resolves.toEqual({ email: 'ana@cliente.test', ...NORMALIZED });
  });

  it('conta sem cliente devolve o perfil vazio com o e-mail', async () => {
    await expect(new GetProfile({ profiles }).execute(ACCOUNT)).resolves.toEqual({
      email: 'ana@cliente.test',
      fullName: '',
      phone: '',
      cpf: '',
      shippingAddress: null,
    });
  });
});

describe('CONTA-39: atualização válida', () => {
  it('grava nome, telefone, CPF e endereço normalizados e devolve o perfil com o e-mail', async () => {
    await expect(update(VALID)).resolves.toEqual({ email: 'ana@cliente.test', ...NORMALIZED });

    expect(profiles.profiles.get(7)).toEqual(NORMALIZED);
  });

  it('ignora campos fora da lista, como data de nascimento e endereço de cobrança', async () => {
    await update({ ...VALID, birthDate: '1990-01-01', defaultBillingAddress: { street: 'Outra' }, email: 'outra@cliente.test' });

    expect(profiles.profiles.get(7)).toEqual(NORMALIZED);
  });
});

describe('CONTA-40: dado inválido', () => {
  it('recusa com ValidationFailed e os campos, sem gravar', async () => {
    profiles.profiles.set(7, { ...NORMALIZED });

    const error = await update({ ...VALID, phone: '1234', shippingAddress: { ...ADDRESS, zipcode: '0100', state: 'XX' } }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ValidationFailedError);
    expect((error as ValidationFailedError).fields).toEqual({ phone: 'invalid_phone', zipcode: 'invalid_zipcode', state: 'invalid_state' });
    expect(profiles.profiles.get(7)).toEqual(NORMALIZED);
  });
});

describe('CONTA-41: CPF de outra conta', () => {
  it('recusa com CpfTaken sem gravar', async () => {
    profiles.profiles.set(8, { ...NORMALIZED, fullName: 'Bia' });

    await expect(update(VALID)).rejects.toBeInstanceOf(CpfTakenError);
    expect(profiles.profiles.has(7)).toBe(false);
  });

  it('o próprio CPF salvo não conta como de outra conta', async () => {
    profiles.profiles.set(7, { ...NORMALIZED, phone: '1133334444' });

    await expect(update(VALID)).resolves.toMatchObject({ phone: '11988887777' });
  });
});
