import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage, { metadata } from './page';

const router = { replace: vi.fn(), push: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));

async function renderPage(params: Record<string, string>) {
  render(await LoginPage({ searchParams: Promise.resolve(params) }));
}

async function logIn() {
  await userEvent.type(screen.getByLabelText('E-mail'), 'maria@exemplo.com');
  await userEvent.type(screen.getByLabelText('Senha'), 'senha-segura');
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 })));
  router.replace.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('página /entrar', () => {
  it('mostra o título e o formulário', async () => {
    await renderPage({});

    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(metadata.title).toBe('Entrar — Embare Pearls');
  });

  it.each([
    ['confirmado', 'E-mail confirmado. Agora é só entrar.'],
    ['senha', 'Senha alterada. Entre com a nova senha.'],
    ['excluida', 'Sua conta foi excluída.'],
  ])('com ?%s=1 mostra "%s"', async (param, message) => {
    await renderPage({ [param]: '1' });

    expect(screen.getByRole('status')).toHaveTextContent(message);
  });

  it('depois do login leva ao caminho do parâmetro voltar', async () => {
    await renderPage({ voltar: '/minha-conta/pedidos/EMB-1' });

    await logIn();

    expect(router.replace).toHaveBeenCalledWith('/minha-conta/pedidos/EMB-1');
  });

  it('sem voltar leva a /minha-conta', async () => {
    await renderPage({});

    await logIn();

    expect(router.replace).toHaveBeenCalledWith('/minha-conta');
  });

  it.each(['//golpe.com', 'https://golpe.com', 'carrinho'])(
    'ignora voltar=%s, que não é caminho do site, e leva a /minha-conta',
    async (voltar) => {
      await renderPage({ voltar });

      await logIn();

      expect(router.replace).toHaveBeenCalledWith('/minha-conta');
    },
  );
});
