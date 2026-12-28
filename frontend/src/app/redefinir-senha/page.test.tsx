import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ResetPasswordPage, { metadata } from './page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));

async function renderPage(params: Record<string, string>) {
  render(await ResetPasswordPage({ searchParams: Promise.resolve(params) }));
}

describe('página /redefinir-senha', () => {
  it('com código mostra o formulário de nova senha', async () => {
    await renderPage({ code: '1700000000.abc' });

    expect(screen.getByRole('heading', { level: 1, name: 'Criar nova senha' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nova senha')).toBeInTheDocument();
    expect(screen.getByLabelText('Repita a nova senha')).toBeInTheDocument();
    expect(metadata.title).toBe('Criar nova senha — Embare Pearls');
  });

  it('sem código mostra a mensagem de link inválido com link para /esqueci-senha', async () => {
    await renderPage({});

    expect(screen.getByRole('alert')).toHaveTextContent('Link inválido ou já usado. Peça um novo.');
    expect(screen.getByRole('link', { name: 'Pedir um novo link' })).toHaveAttribute('href', '/esqueci-senha');
    expect(screen.queryByLabelText('Nova senha')).not.toBeInTheDocument();
  });
});
