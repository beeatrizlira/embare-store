import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AccountLayout from './layout';

vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));

describe('layout de /minha-conta', () => {
  it('mostra o menu Pedidos, Meus dados, Senha, Excluir conta e o conteúdo da página', () => {
    render(
      <AccountLayout>
        <p>conteúdo da página</p>
      </AccountLayout>,
    );

    const menu = within(screen.getByRole('navigation', { name: 'Minha conta' }));
    expect(menu.getByRole('link', { name: 'Pedidos' })).toHaveAttribute('href', '/minha-conta');
    expect(menu.getByRole('link', { name: 'Meus dados' })).toHaveAttribute('href', '/minha-conta/dados');
    expect(menu.getByRole('link', { name: 'Senha' })).toHaveAttribute('href', '/minha-conta/senha');
    expect(menu.getByRole('link', { name: 'Excluir conta' })).toHaveAttribute('href', '/minha-conta/excluir');
    expect(screen.getByText('conteúdo da página')).toBeInTheDocument();
  });

  it('o botão Sair envia um POST para /api/conta/sair', () => {
    render(
      <AccountLayout>
        <p>conteúdo</p>
      </AccountLayout>,
    );

    const button = screen.getByRole('button', { name: 'Sair' });
    expect(button).toHaveAttribute('type', 'submit');
    const form = button.closest('form');
    expect(form).toHaveAttribute('action', '/api/conta/sair');
    expect(form).toHaveAttribute('method', 'post');
  });
});
