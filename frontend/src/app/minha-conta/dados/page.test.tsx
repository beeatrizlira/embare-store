import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireAccount } from '../account-session';
import ProfilePage, { metadata } from './page';

vi.mock('../account-session', () => ({ requireAccount: vi.fn() }));

const profile = {
  email: 'ana@exemplo.com',
  fullName: 'Ana Souza',
  phone: '11999998888',
  cpf: '52998224725',
  shippingAddress: {
    zipcode: '01001000',
    street: 'Praça da Sé',
    number: '100',
    complement: 'Apto 1',
    neighborhood: 'Sé',
    city: 'São Paulo',
    state: 'SP',
  },
};

beforeEach(() => {
  vi.mocked(requireAccount).mockReset();
});

describe('página /minha-conta/dados', () => {
  it('confere a sessão com o caminho aberto e mostra o formulário preenchido com o perfil', async () => {
    vi.mocked(requireAccount).mockResolvedValue({ token: 'jwt', profile });

    render(await ProfilePage());

    expect(requireAccount).toHaveBeenCalledWith('/minha-conta/dados');
    expect(screen.getByRole('heading', { level: 1, name: 'Meus dados' })).toBeInTheDocument();
    expect(metadata.title).toBe('Meus dados — Embare Pearls');
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Ana Souza');
    expect(screen.getByLabelText('CPF')).toHaveValue('529.982.247-25');
    expect(screen.getByLabelText('Telefone')).toHaveValue('(11) 99999-8888');
    expect(screen.getByLabelText('CEP')).toHaveValue('01001-000');
    expect(screen.getByLabelText('Logradouro')).toHaveValue('Praça da Sé');
    expect(screen.getByLabelText('Número')).toHaveValue('100');
    expect(screen.getByLabelText('Complemento')).toHaveValue('Apto 1');
    expect(screen.getByLabelText('Bairro')).toHaveValue('Sé');
    expect(screen.getByLabelText('Cidade')).toHaveValue('São Paulo');
    expect(screen.getByLabelText('UF')).toHaveValue('SP');
  });

  it('mostra o e-mail da conta sem campo editável', async () => {
    vi.mocked(requireAccount).mockResolvedValue({ token: 'jwt', profile });

    render(await ProfilePage());

    expect(screen.getByText('ana@exemplo.com')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('ana@exemplo.com')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/e-mail/i)).not.toBeInTheDocument();
  });

  it('perfil sem endereço deixa os campos do endereço vazios', async () => {
    vi.mocked(requireAccount).mockResolvedValue({
      token: 'jwt',
      profile: { email: 'ana@exemplo.com', fullName: '', phone: '', cpf: '', shippingAddress: null },
    });

    render(await ProfilePage());

    expect(screen.getByLabelText('Nome completo')).toHaveValue('');
    expect(screen.getByLabelText('CEP')).toHaveValue('');
    expect(screen.getByLabelText('UF')).toHaveValue('');
  });
});
