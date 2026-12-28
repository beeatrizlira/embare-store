import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ResetPasswordForm from './ResetPasswordForm';

const router = { replace: vi.fn(), push: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

let fetchMock: ReturnType<typeof vi.fn>;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

async function submit(password: string, confirmation: string) {
  if (password) await userEvent.type(screen.getByLabelText('Nova senha'), password);
  if (confirmation) await userEvent.type(screen.getByLabelText('Repita a nova senha'), confirmation);
  await userEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  router.replace.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formulário de nova senha', () => {
  it('envia o código e a senha duas vezes e leva a /entrar?senha=1', async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true }));
    render(<ResetPasswordForm code="1700000000.abc" />);

    await submit('nova-senha-1', 'nova-senha-1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/conta/nova-senha');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      code: '1700000000.abc',
      password: 'nova-senha-1',
      passwordConfirmation: 'nova-senha-1',
    });
    expect(router.replace).toHaveBeenCalledWith('/entrar?senha=1');
  });

  it('com senhas diferentes mostra "As senhas não são iguais." sem enviar e foca a confirmação', async () => {
    render(<ResetPasswordForm code="abc" />);

    await submit('nova-senha-1', 'nova-senha-2');

    const confirmation = screen.getByLabelText('Repita a nova senha');
    expect(confirmation).toHaveAccessibleDescription('As senhas não são iguais.');
    expect(confirmation).toHaveAttribute('aria-invalid', 'true');
    expect(confirmation).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com senha de 7 caracteres mostra a mensagem de senha curta sem enviar', async () => {
    render(<ResetPasswordForm code="abc" />);

    await submit('1234567', '1234567');

    const password = screen.getByLabelText('Nova senha');
    expect(password).toHaveAccessibleDescription('A senha precisa ter pelo menos 8 caracteres.');
    expect(password).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com senha de 73 caracteres mostra a mensagem de senha longa sem enviar', async () => {
    render(<ResetPasswordForm code="abc" />);

    const long = 'a'.repeat(73);
    await submit(long, long);

    expect(screen.getByLabelText('Nova senha')).toHaveAccessibleDescription('A senha pode ter no máximo 72 caracteres.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com invalid_link mostra a mensagem com link para /esqueci-senha e não navega', async () => {
    fetchMock.mockResolvedValue(json(400, { error: 'invalid_link' }));
    render(<ResetPasswordForm code="usado" />);

    await submit('nova-senha-1', 'nova-senha-1');

    expect(await screen.findByRole('alert')).toHaveTextContent('Link inválido ou já usado. Peça um novo.');
    expect(screen.getByRole('link', { name: 'Pedir um novo link' })).toHaveAttribute('href', '/esqueci-senha');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('com excesso de tentativas mostra a mensagem de limite', async () => {
    fetchMock.mockResolvedValue(json(429, { error: 'rate_limited' }));
    render(<ResetPasswordForm code="abc" />);

    await submit('nova-senha-1', 'nova-senha-1');

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente de novo em alguns minutos.');
  });

  it('desabilita o botão enquanto envia', async () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined));
    render(<ResetPasswordForm code="abc" />);

    await submit('nova-senha-1', 'nova-senha-1');

    expect(screen.getByRole('button', { name: 'Salvar nova senha' })).toBeDisabled();
  });
});
