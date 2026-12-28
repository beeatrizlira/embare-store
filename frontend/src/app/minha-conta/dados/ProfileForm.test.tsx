import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProfileForm from './ProfileForm';

const profile = {
  email: 'ana@exemplo.com',
  fullName: 'Ana Souza',
  phone: '11999998888',
  cpf: '52998224725',
  shippingAddress: {
    zipcode: '01001000',
    street: 'Praça da Sé',
    number: '100',
    complement: '',
    neighborhood: 'Sé',
    city: 'São Paulo',
    state: 'SP',
  },
};

const emptyProfile = { email: 'ana@exemplo.com', fullName: '', phone: '', cpf: '', shippingAddress: null };

let fetchMock: ReturnType<typeof vi.fn>;

function apiResponds(status: number, body: unknown) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

async function save() {
  await userEvent.click(screen.getByRole('button', { name: 'Salvar dados' }));
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formulário de Meus dados', () => {
  it('salva nome, telefone, CPF e endereço por PUT /api/conta/perfil e mostra "Dados salvos."', async () => {
    apiResponds(200, profile);
    render(<ProfileForm profile={profile} />);

    await userEvent.clear(screen.getByLabelText('Telefone'));
    await userEvent.type(screen.getByLabelText('Telefone'), '11988887777');
    await userEvent.type(screen.getByLabelText('Complemento'), 'Apto 2');
    await save();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/conta/perfil');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({
      fullName: 'Ana Souza',
      phone: '11988887777',
      cpf: '52998224725',
      shippingAddress: {
        zipcode: '01001000',
        street: 'Praça da Sé',
        number: '100',
        complement: 'Apto 2',
        neighborhood: 'Sé',
        city: 'São Paulo',
        state: 'SP',
      },
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Dados salvos.');
  });

  it('aplica as máscaras do carrinho ao digitar', async () => {
    render(<ProfileForm profile={emptyProfile} />);

    await userEvent.type(screen.getByLabelText('CPF'), '52998224725');
    await userEvent.type(screen.getByLabelText('Telefone'), '11988887777');
    await userEvent.type(screen.getByLabelText('CEP'), '01001000');
    await userEvent.type(screen.getByLabelText('UF'), 'sp');

    expect(screen.getByLabelText('CPF')).toHaveValue('529.982.247-25');
    expect(screen.getByLabelText('Telefone')).toHaveValue('(11) 98888-7777');
    expect(screen.getByLabelText('CEP')).toHaveValue('01001-000');
    expect(screen.getByLabelText('UF')).toHaveValue('SP');
  });

  it('campos inválidos mostram as mesmas mensagens do carrinho, ligadas ao campo, focam o primeiro e não enviam', async () => {
    render(<ProfileForm profile={emptyProfile} />);

    await userEvent.type(screen.getByLabelText('CPF'), '11111111111');
    await userEvent.type(screen.getByLabelText('Telefone'), '1199');
    await save();

    const expected: Array<[string, string]> = [
      ['Nome completo', 'Informe seu nome completo.'],
      ['CPF', 'Informe um CPF valido.'],
      ['Telefone', 'Informe um telefone valido com DDD.'],
      ['CEP', 'Informe um CEP valido.'],
      ['Logradouro', 'Informe o logradouro.'],
      ['Número', 'Informe o numero.'],
      ['Bairro', 'Informe o bairro.'],
      ['Cidade', 'Informe a cidade.'],
      ['UF', 'Informe a UF com 2 letras.'],
    ];
    for (const [label, message] of expected) {
      expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message);
    }
    expect(screen.getByLabelText('Complemento')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('Nome completo')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('erros de campo do servidor aparecem com a mensagem do campo', async () => {
    apiResponds(400, { error: 'validation', fields: { phone: 'invalid_phone', state: 'invalid_state' } });
    render(<ProfileForm profile={profile} />);

    await save();

    expect(await screen.findByText('Informe um telefone valido com DDD.')).toBeInTheDocument();
    expect(screen.getByLabelText('Telefone')).toHaveAccessibleDescription('Informe um telefone valido com DDD.');
    expect(screen.getByLabelText('UF')).toHaveAccessibleDescription('Informe a UF com 2 letras.');
    expect(screen.getByLabelText('Telefone')).toHaveFocus();
    expect(screen.queryByText('Dados salvos.')).not.toBeInTheDocument();
  });

  it('CPF de outra conta → "Este CPF já está em outra conta." no campo CPF', async () => {
    apiResponds(409, { error: 'cpf_taken' });
    render(<ProfileForm profile={profile} />);

    await save();

    expect(await screen.findByText('Este CPF já está em outra conta.')).toBeInTheDocument();
    expect(screen.getByLabelText('CPF')).toHaveAccessibleDescription('Este CPF já está em outra conta.');
    expect(screen.getByLabelText('CPF')).toHaveFocus();
  });

  it('loja fora do ar → mensagem de indisponível', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<ProfileForm profile={profile} />);

    await save();

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível falar com a loja agora. Tente de novo.');
  });
});
