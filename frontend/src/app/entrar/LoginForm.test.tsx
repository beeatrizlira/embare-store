import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoginForm from './LoginForm';

const router = { replace: vi.fn(), push: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

let fetchMock: ReturnType<typeof vi.fn>;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

async function logIn(email = 'maria@exemplo.com', password = 'senha-segura') {
  if (email) await userEvent.type(screen.getByLabelText('E-mail'), email);
  if (password) await userEvent.type(screen.getByLabelText('Senha'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  router.replace.mockClear();
  router.push.mockClear();
  router.refresh.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formulário de login', () => {
  it('envia e-mail e senha e navega para o caminho de volta, atualizando a página', async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true }));
    render(<LoginForm returnPath="/carrinho" />);

    await logIn();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/conta/entrar');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ email: 'maria@exemplo.com', password: 'senha-segura' });
    expect(router.replace).toHaveBeenCalledWith('/carrinho');
    expect(router.refresh).toHaveBeenCalled();
  });

  it('com credenciais erradas mostra "E-mail ou senha incorretos." e não navega', async () => {
    fetchMock.mockResolvedValue(json(401, { error: 'invalid_credentials' }));
    render(<LoginForm returnPath="/minha-conta" />);

    await logIn();

    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('com excesso de tentativas mostra a mensagem de limite', async () => {
    fetchMock.mockResolvedValue(json(429, { error: 'rate_limited' }));
    render(<LoginForm returnPath="/minha-conta" />);

    await logIn();

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente de novo em alguns minutos.');
  });

  it('com conta não confirmada mostra a mensagem e o botão de reenviar, que responde com a mensagem neutra', async () => {
    fetchMock.mockResolvedValueOnce(json(403, { error: 'not_confirmed' })).mockResolvedValueOnce(json(200, { ok: true }));
    render(<LoginForm returnPath="/minha-conta" />);

    await logIn();

    expect(await screen.findByRole('alert')).toHaveTextContent('Confirme seu e-mail para entrar.');
    await userEvent.click(screen.getByRole('button', { name: 'Reenviar link de confirmação' }));

    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('/api/conta/reenviar-confirmacao');
    expect(JSON.parse(init.body)).toEqual({ email: 'maria@exemplo.com' });
    expect(
      await screen.findByText('Se houver uma conta pendente com este e-mail, enviamos um novo link.'),
    ).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('com e-mail inválido mostra o erro no campo, foca e não envia', async () => {
    render(<LoginForm returnPath="/minha-conta" />);

    await logIn('maria');

    const email = screen.getByLabelText('E-mail');
    expect(email).toHaveAccessibleDescription('Informe um e-mail válido.');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('desabilita o botão enquanto envia', async () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined));
    render(<LoginForm returnPath="/minha-conta" />);

    await logIn();

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled();
  });

  it('tem links para criar conta e recuperar a senha', () => {
    render(<LoginForm returnPath="/minha-conta" />);

    expect(screen.getByRole('link', { name: 'Criar conta' })).toHaveAttribute('href', '/cadastro');
    expect(screen.getByRole('link', { name: 'Esqueci minha senha' })).toHaveAttribute('href', '/esqueci-senha');
  });
});
