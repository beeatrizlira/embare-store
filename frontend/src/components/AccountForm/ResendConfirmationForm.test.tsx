import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ResendConfirmationForm from './ResendConfirmationForm';

let fetchMock: ReturnType<typeof vi.fn>;

function apiResponds(status: number, body: unknown) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

async function submit(email: string) {
  if (email) await userEvent.type(screen.getByLabelText('E-mail'), email);
  await userEvent.click(screen.getByRole('button', { name: 'Reenviar link de confirmação' }));
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formulário de reenvio da confirmação', () => {
  it('envia o e-mail e mostra a mensagem neutra', async () => {
    apiResponds(200, { ok: true });
    render(<ResendConfirmationForm />);

    await submit('maria@exemplo.com');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/conta/reenviar-confirmacao');
    expect(JSON.parse(init.body)).toEqual({ email: 'maria@exemplo.com' });
    expect(
      await screen.findByText('Se houver uma conta pendente com este e-mail, enviamos um novo link.'),
    ).toBeInTheDocument();
  });

  it('com e-mail inválido mostra o erro no campo, foca e não envia', async () => {
    render(<ResendConfirmationForm />);

    await submit('maria');

    const email = screen.getByLabelText('E-mail');
    expect(email).toHaveAccessibleDescription('Informe um e-mail válido.');
    expect(email).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com excesso de tentativas mostra a mensagem de limite em vez da neutra', async () => {
    apiResponds(429, { error: 'rate_limited' });
    render(<ResendConfirmationForm />);

    await submit('maria@exemplo.com');

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente de novo em alguns minutos.');
    expect(screen.queryByText(/Se houver uma conta pendente/)).not.toBeInTheDocument();
  });
});
