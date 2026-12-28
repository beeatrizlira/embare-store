import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireAccount } from '../account-session';
import DeleteAccountPage, { metadata } from './page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock('../account-session', () => ({ requireAccount: vi.fn() }));

beforeEach(() => {
  vi.mocked(requireAccount).mockReset();
  vi.mocked(requireAccount).mockResolvedValue({
    token: 'jwt',
    profile: { email: 'ana@exemplo.com', fullName: '', phone: '', cpf: '', shippingAddress: null },
  });
});

describe('página /minha-conta/excluir', () => {
  it('confere a sessão com o caminho aberto', async () => {
    render(await DeleteAccountPage());

    expect(requireAccount).toHaveBeenCalledWith('/minha-conta/excluir');
    expect(screen.getByRole('heading', { level: 1, name: 'Excluir conta' })).toBeInTheDocument();
    expect(metadata.title).toBe('Excluir conta — Embare Pearls');
  });

  it('explica antes do botão que não pode ser desfeito e que os pedidos ficam guardados por obrigação legal', async () => {
    render(await DeleteAccountPage());

    const irreversible = screen.getByText(/A exclusão não pode ser desfeita\./);
    const orders = screen.getByText('Os pedidos já feitos ficam guardados pela loja por obrigação legal.');
    const button = screen.getByRole('button', { name: 'Excluir minha conta' });
    expect(irreversible.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(orders.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
