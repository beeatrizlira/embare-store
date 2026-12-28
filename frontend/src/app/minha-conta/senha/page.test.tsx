import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireAccount } from '../account-session';
import ChangePasswordPage, { metadata } from './page';

vi.mock('../account-session', () => ({ requireAccount: vi.fn() }));

beforeEach(() => {
  vi.mocked(requireAccount).mockReset();
  vi.mocked(requireAccount).mockResolvedValue({
    token: 'jwt',
    profile: { email: 'ana@exemplo.com', fullName: '', phone: '', cpf: '', shippingAddress: null },
  });
});

describe('página /minha-conta/senha', () => {
  it('confere a sessão com o caminho aberto e mostra os três campos', async () => {
    render(await ChangePasswordPage());

    expect(requireAccount).toHaveBeenCalledWith('/minha-conta/senha');
    expect(screen.getByRole('heading', { level: 1, name: 'Trocar senha' })).toBeInTheDocument();
    expect(metadata.title).toBe('Trocar senha — Embare Pearls');
    expect(screen.getByLabelText('Senha atual')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Nova senha')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Repita a nova senha')).toHaveAttribute('type', 'password');
  });
});
