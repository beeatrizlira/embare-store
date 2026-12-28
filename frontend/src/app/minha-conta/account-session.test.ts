import { beforeEach, describe, expect, it, vi } from 'vitest';
import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { strapiServerFetch } from '@/lib/strapi-server';
import { requireAccount } from './account-session';

const REDIRECT = new Error('NEXT_REDIRECT');

vi.mock('next/navigation', () => ({
  redirect: vi.fn(() => {
    throw REDIRECT;
  }),
}));
vi.mock('@/lib/session', () => ({ getSessionToken: vi.fn() }));
vi.mock('@/lib/strapi-server', () => ({ strapiServerFetch: vi.fn() }));

const profile = {
  email: 'ana@exemplo.com',
  fullName: 'Ana Souza',
  phone: '11999998888',
  cpf: '52998224725',
  shippingAddress: null,
};

function redirectedTo() {
  const target = String(vi.mocked(redirect).mock.calls[0][0]);
  const url = new URL(target, 'http://loja.test');
  return { pathname: url.pathname, voltar: url.searchParams.get('voltar') };
}

beforeEach(() => {
  vi.mocked(redirect).mockClear();
  vi.mocked(getSessionToken).mockReset();
  vi.mocked(strapiServerFetch).mockReset();
});

describe('requireAccount', () => {
  it('sem cookie leva a /entrar?voltar={caminho} sem chamar o Strapi', async () => {
    vi.mocked(getSessionToken).mockResolvedValue(null);

    await expect(requireAccount('/minha-conta/pedidos/EMB-1')).rejects.toBe(REDIRECT);

    expect(redirectedTo()).toEqual({ pathname: '/entrar', voltar: '/minha-conta/pedidos/EMB-1' });
    expect(strapiServerFetch).not.toHaveBeenCalled();
  });

  it('mantém a busca do caminho no voltar', async () => {
    vi.mocked(getSessionToken).mockResolvedValue(null);

    await expect(requireAccount('/minha-conta?pagina=2')).rejects.toBe(REDIRECT);

    expect(redirectedTo()).toEqual({ pathname: '/entrar', voltar: '/minha-conta?pagina=2' });
  });

  it.each([401, 403])('Strapi responde %s → /api/conta/sair?voltar={caminho}', async (status) => {
    vi.mocked(getSessionToken).mockResolvedValue('jwt-vencido');
    vi.mocked(strapiServerFetch).mockResolvedValue({ status, data: null });

    await expect(requireAccount('/minha-conta/dados')).rejects.toBe(REDIRECT);

    expect(redirectedTo()).toEqual({ pathname: '/api/conta/sair', voltar: '/minha-conta/dados' });
  });

  it('com sessão válida confere o token em /clientes/me e devolve o token e o perfil', async () => {
    vi.mocked(getSessionToken).mockResolvedValue('jwt-da-cliente');
    vi.mocked(strapiServerFetch).mockResolvedValue({ status: 200, data: { data: profile } });

    const session = await requireAccount('/minha-conta');

    expect(strapiServerFetch).toHaveBeenCalledWith('/clientes/me', { token: 'jwt-da-cliente' });
    expect(session).toEqual({ token: 'jwt-da-cliente', profile });
    expect(redirect).not.toHaveBeenCalled();
  });
});
