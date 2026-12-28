import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

const categoriesWithSubmenu = [
  {
    id: 1,
    name: 'Brincos',
    href: '/categorias/brincos',
    subcategories: [
      { id: 11, name: 'Argolas', href: '/categorias/argolas' },
      { id: 12, name: 'Pérolas', href: '/categorias/perolas' },
    ],
  },
  { id: 2, name: 'Colares', href: '/categorias/colares', subcategories: [] },
];

function stubCategories() {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url === '/api/navigation/categories') {
        return Promise.resolve(new Response(JSON.stringify({ data: categoriesWithSubmenu }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ logado: false }), { status: 200 }));
    }),
  );
}

async function renderWithSubmenu() {
  stubCategories();
  const user = userEvent.setup();
  render(<Header />);
  const toggle = await screen.findByRole('button', { name: 'Subcategorias de Brincos' });
  return { user, toggle };
}

describe('submenu de categorias pelo teclado', () => {
  it('o botão começa fechado e aponta para o submenu com aria-controls', async () => {
    const { toggle } = await renderWithSubmenu();

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const submenu = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(submenu).not.toBeNull();
    expect(screen.queryByRole('link', { name: 'Argolas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Subcategorias de Colares' })).not.toBeInTheDocument();
  });

  it('Enter abre o submenu, os links são alcançáveis com Tab e Espaço fecha', async () => {
    const { user, toggle } = await renderWithSubmenu();

    toggle.focus();
    await user.keyboard('{Enter}');

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const submenu = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(submenu).toContainElement(screen.getByRole('link', { name: 'Argolas' }));

    await user.tab();
    expect(screen.getByRole('link', { name: 'Argolas' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Pérolas' })).toHaveFocus();

    toggle.focus();
    await user.keyboard(' ');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Argolas' })).not.toBeInTheDocument();
  });

  it('Esc num link do submenu fecha o submenu e devolve o foco ao botão', async () => {
    const { user, toggle } = await renderWithSubmenu();

    toggle.focus();
    await user.keyboard('{Enter}');
    await user.tab();
    expect(screen.getByRole('link', { name: 'Argolas' })).toHaveFocus();

    await user.keyboard('{Escape}');

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Argolas' })).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();
  });

  it('o foco saindo da categoria fecha o submenu', async () => {
    const { user, toggle } = await renderWithSubmenu();

    toggle.focus();
    await user.keyboard('{Enter}');
    await user.tab();
    await user.tab();
    await user.tab();

    expect(screen.getByRole('link', { name: 'Colares' })).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('passar o mouse continua abrindo o submenu', async () => {
    const { toggle } = await renderWithSubmenu();

    fireEvent.mouseEnter(screen.getByRole('link', { name: 'Brincos' }).parentElement as HTMLElement);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Argolas' })).toBeInTheDocument();
  });
});
