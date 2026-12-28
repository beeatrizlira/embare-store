import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DeleteAccountForm from './DeleteAccountForm';

const router = { replace: vi.fn(), push: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

let fetchMock: ReturnType<typeof vi.fn>;

function apiResponds(status: number, body: unknown) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

async function confirmWith(password: string) {
  await userEvent.type(screen.getByLabelText('Senha'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Excluir minha conta' }));
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  router.replace.mockClear();
  router.refresh.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formulário de excluir conta', () => {
  it('com a senha certa exclui e leva a /entrar?excluida=1', async () => {
    apiResponds(200, { ok: true });
    render(<DeleteAccountForm />);

    await confirmWith('senha-boa-1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/conta/excluir');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ password: 'senha-boa-1' });
    expect(router.replace).toHaveBeenCalledWith('/entrar?excluida=1');
    expect(router.refresh).toHaveBeenCalled();
  });

  it('senha errada → "Senha incorreta." no campo, com foco, sem sair da página', async () => {
    apiResponds(401, { error: 'wrong_password' });
    render(<DeleteAccountForm />);

    await confirmWith('errada');

    const password = screen.getByLabelText('Senha');
    expect(await screen.findByText('Senha incorreta.')).toBeInTheDocument();
    expect(password).toHaveAccessibleDescription('Senha incorreta.');
    expect(password).toHaveFocus();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('excesso de tentativas → mensagem de limite', async () => {
    apiResponds(429, { error: 'rate_limited' });
    render(<DeleteAccountForm />);

    await confirmWith('errada');

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente de novo em alguns minutos.');
    expect(router.replace).not.toHaveBeenCalled();
  });
});
