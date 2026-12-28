import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Header from '.';

vi.mock('../Search', () => ({ default: () => null }));
vi.mock('../CartDrawer', () => ({ default: () => null }));
vi.mock('./Sidebar', () => ({ default: () => null }));

function stubApi(session: () => Promise<Response>) {
  const fetchMock = vi.fn((url: string) => {
    if (url === '/api/conta/sessao') return session();
    return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ícone de conta do cabeçalho', () => {
  it('com sessão aberta é um link para /minha-conta com o nome "Minha conta"', async () => {
    const fetchMock = stubApi(() => Promise.resolve(new Response(JSON.stringify({ logado: true }), { status: 200 })));

    render(<Header />);

    const link = await screen.findByRole('link', { name: 'Minha conta' });
    expect(link).toHaveAttribute('href', '/minha-conta');
    expect(screen.queryByRole('link', { name: 'Entrar' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/conta/sessao', expect.anything());
  });

  it('sem sessão é um link para /entrar com o nome "Entrar"', async () => {
    const fetchMock = stubApi(() => Promise.resolve(new Response(JSON.stringify({ logado: false }), { status: 200 })));

    render(<Header />);

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/conta/sessao', expect.anything()));
    const link = await screen.findByRole('link', { name: 'Entrar' });
    expect(link).toHaveAttribute('href', '/entrar');
    expect(screen.queryByRole('link', { name: 'Minha conta' })).not.toBeInTheDocument();
  });

  it('com erro na consulta da sessão é um link para /entrar com o nome "Entrar"', async () => {
    stubApi(() => Promise.reject(new TypeError('fetch failed')));

    render(<Header />);

    const link = await screen.findByRole('link', { name: 'Entrar' });
    expect(link).toHaveAttribute('href', '/entrar');
    expect(screen.queryByRole('link', { name: 'Minha conta' })).not.toBeInTheDocument();
  });
});
