import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { strapiServerFetch } from '@/lib/strapi-server';
import { requireAccount } from './account-session';
import OrdersPage, { metadata } from './page';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/minha-conta',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/strapi-server', () => ({ strapiServerFetch: vi.fn() }));
vi.mock('./account-session', () => ({ requireAccount: vi.fn() }));

const orders = [
  { orderNumber: 'EMB-0002', createdAt: '2026-03-05T15:00:00.000Z', status: 'shipped', total: 230.5 },
  { orderNumber: 'EMB-0001', createdAt: '2026-01-20T12:00:00.000Z', status: 'pending_payment', total: 99.9 },
];

function strapiReturns(data: unknown[], pagination = { page: 1, pageSize: 10, pageCount: 1, total: data.length }) {
  vi.mocked(strapiServerFetch).mockResolvedValue({ status: 200, data: { data, meta: { pagination } } });
}

async function renderPage(params: Record<string, string> = {}) {
  render(await OrdersPage({ searchParams: Promise.resolve(params) }));
}

beforeEach(() => {
  vi.mocked(strapiServerFetch).mockReset();
  vi.mocked(requireAccount).mockReset();
  vi.mocked(requireAccount).mockResolvedValue({
    token: 'jwt-da-cliente',
    profile: { email: 'ana@exemplo.com', fullName: '', phone: '', cpf: '', shippingAddress: null },
  });
  router.push.mockClear();
});

describe('página /minha-conta', () => {
  it('confere a sessão com o caminho aberto e pede a página 1 com o token', async () => {
    strapiReturns(orders);

    await renderPage();

    expect(requireAccount).toHaveBeenCalledWith('/minha-conta');
    expect(strapiServerFetch).toHaveBeenCalledWith('/me/pedidos?page=1', { token: 'jwt-da-cliente' });
    expect(screen.getByRole('heading', { level: 1, name: 'Meus pedidos' })).toBeInTheDocument();
    expect(metadata.title).toBe('Meus pedidos — Embare Pearls');
  });

  it('cada linha mostra número, data dd/mm/aaaa, rótulo do status, total em R$ e link para o detalhe', async () => {
    strapiReturns(orders);

    await renderPage();

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);

    const first = within(rows[0]);
    expect(first.getByRole('link', { name: /EMB-0002/ })).toHaveAttribute('href', '/minha-conta/pedidos/EMB-0002');
    expect(rows[0]).toHaveTextContent('05/03/2026');
    expect(rows[0]).toHaveTextContent('Enviado');
    expect(rows[0]).toHaveTextContent('R$ 230,50');

    const second = within(rows[1]);
    expect(second.getByRole('link', { name: /EMB-0001/ })).toHaveAttribute('href', '/minha-conta/pedidos/EMB-0001');
    expect(rows[1]).toHaveTextContent('20/01/2026');
    expect(rows[1]).toHaveTextContent('Aguardando pagamento');
    expect(rows[1]).toHaveTextContent('R$ 99,90');
  });

  it('sem pedidos mostra "Você ainda não tem pedidos." com o link "Ver produtos" para a página inicial', async () => {
    strapiReturns([], { page: 1, pageSize: 10, pageCount: 0, total: 0 });

    await renderPage();

    expect(screen.getByText('Você ainda não tem pedidos.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver produtos' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('?pagina=2 pede a página 2 e devolve o caminho com a página na guarda da sessão', async () => {
    strapiReturns(orders, { page: 2, pageSize: 10, pageCount: 3, total: 22 });

    await renderPage({ pagina: '2' });

    expect(requireAccount).toHaveBeenCalledWith('/minha-conta?pagina=2');
    expect(strapiServerFetch).toHaveBeenCalledWith('/me/pedidos?page=2', { token: 'jwt-da-cliente' });
    const pagination = within(screen.getByRole('navigation', { name: 'Paginação dos pedidos' }));
    expect(pagination.getByRole('button', { name: '2' })).toHaveAttribute('aria-current', 'page');
  });

  it('a paginação troca de página pelo parâmetro pagina', async () => {
    strapiReturns(orders, { page: 2, pageSize: 10, pageCount: 3, total: 22 });

    await renderPage({ pagina: '2' });
    await userEvent.click(screen.getByRole('button', { name: 'Próxima' }));

    expect(router.push).toHaveBeenCalledWith('/minha-conta?pagina=3', { scroll: true });
  });

  it.each(['0', 'abc', '-1'])('?pagina=%s inválida pede a página 1', async (pagina) => {
    strapiReturns(orders);

    await renderPage({ pagina });

    expect(strapiServerFetch).toHaveBeenCalledWith('/me/pedidos?page=1', { token: 'jwt-da-cliente' });
  });
});
