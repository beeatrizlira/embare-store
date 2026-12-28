import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ForgotPasswordForm from './ForgotPasswordForm';

const NEUTRAL = 'Se houver uma conta com este e-mail, enviamos um link para criar uma nova senha.';
let fetchMock: ReturnType<typeof vi.fn>;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

async function submit(email: string) {
  await userEvent.type(screen.getByLabelText('E-mail'), email);
  await userEvent.click(screen.getByRole('button', { name: 'Enviar link' }));
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formulário de esqueci a senha', () => {
  it('envia o e-mail e mostra a mensagem neutra', async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true }));
    render(<ForgotPasswordForm />);

    await submit('maria@exemplo.com');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/conta/esqueci-senha');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ email: 'maria@exemplo.com' });
    expect(await screen.findByRole('status')).toHaveTextContent(NEUTRAL);
  });

  it('mostra a mesma mensagem neutra mesmo quando a API recusa o e-mail', async () => {
    fetchMock.mockResolvedValue(json(400, { error: 'validation', fields: { email: 'invalid_email' } }));
    render(<ForgotPasswordForm />);

    await submit('ninguem@exemplo.com');

    expect(await screen.findByRole('status')).toHaveTextContent(NEUTRAL);
  });

  it('com e-mail inválido mostra o erro no campo, foca e não envia', async () => {
    render(<ForgotPasswordForm />);

    await submit('maria@');

    const email = screen.getByLabelText('E-mail');
    expect(email).toHaveAccessibleDescription('Informe um e-mail válido.');
    expect(email).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText(NEUTRAL)).not.toBeInTheDocument();
  });

  it('com excesso de tentativas mostra a mensagem de limite em vez da neutra', async () => {
    fetchMock.mockResolvedValue(json(429, { error: 'rate_limited' }));
    render(<ForgotPasswordForm />);

    await submit('maria@exemplo.com');

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente de novo em alguns minutos.');
    expect(screen.queryByText(NEUTRAL)).not.toBeInTheDocument();
  });

  it('com a loja fora do ar mostra a mensagem de indisponibilidade', async () => {
    fetchMock.mockResolvedValue(json(503, { error: 'unavailable' }));
    render(<ForgotPasswordForm />);

    await submit('maria@exemplo.com');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível falar com a loja agora. Tente de novo.',
    );
  });

  it('desabilita o botão enquanto envia', async () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined));
    render(<ForgotPasswordForm />);

    await submit('maria@exemplo.com');

    expect(screen.getByRole('button', { name: 'Enviar link' })).toBeDisabled();
  });
});
