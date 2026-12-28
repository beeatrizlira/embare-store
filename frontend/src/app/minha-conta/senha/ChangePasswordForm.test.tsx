import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ChangePasswordForm from './ChangePasswordForm';

let fetchMock: ReturnType<typeof vi.fn>;

function apiResponds(status: number, body: unknown) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

async function submit(current: string, password: string, confirmation: string) {
  if (current) await userEvent.type(screen.getByLabelText('Senha atual'), current);
  if (password) await userEvent.type(screen.getByLabelText('Nova senha'), password);
  if (confirmation) await userEvent.type(screen.getByLabelText('Repita a nova senha'), confirmation);
  await userEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formulário de trocar senha', () => {
  it('envia a senha atual e a nova duas vezes e mostra "Senha alterada." na mesma página', async () => {
    apiResponds(200, { ok: true });
    render(<ChangePasswordForm />);

    await submit('senha-antiga-1', 'senha-nova-1', 'senha-nova-1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/conta/trocar-senha');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      currentPassword: 'senha-antiga-1',
      password: 'senha-nova-1',
      passwordConfirmation: 'senha-nova-1',
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Senha alterada.');
    expect(screen.getByLabelText('Senha atual')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Trocar senha' })).toBeInTheDocument();
  });

  it('senha atual errada → "Senha atual incorreta." no campo da senha atual', async () => {
    apiResponds(401, { error: 'wrong_password' });
    render(<ChangePasswordForm />);

    await submit('errada-123', 'senha-nova-1', 'senha-nova-1');

    const current = screen.getByLabelText('Senha atual');
    expect(await screen.findByText('Senha atual incorreta.')).toBeInTheDocument();
    expect(current).toHaveAccessibleDescription('Senha atual incorreta.');
    expect(current).toHaveFocus();
    expect(screen.queryByText('Senha alterada.')).not.toBeInTheDocument();
  });

  it('senha nova igual à atual → "A nova senha precisa ser diferente da atual." no campo da nova senha', async () => {
    apiResponds(400, { error: 'same_password' });
    render(<ChangePasswordForm />);

    await submit('senha-antiga-1', 'senha-antiga-1', 'senha-antiga-1');

    const password = screen.getByLabelText('Nova senha');
    expect(await screen.findByText('A nova senha precisa ser diferente da atual.')).toBeInTheDocument();
    expect(password).toHaveAccessibleDescription('A nova senha precisa ser diferente da atual.');
    expect(password).toHaveFocus();
  });

  it('senhas novas diferentes → "As senhas não são iguais." sem enviar, com foco na confirmação', async () => {
    render(<ChangePasswordForm />);

    await submit('senha-antiga-1', 'senha-nova-1', 'senha-nova-2');

    const confirmation = screen.getByLabelText('Repita a nova senha');
    expect(confirmation).toHaveAccessibleDescription('As senhas não são iguais.');
    expect(confirmation).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('senha nova curta → "A senha precisa ter pelo menos 8 caracteres." sem enviar', async () => {
    render(<ChangePasswordForm />);

    await submit('senha-antiga-1', 'curta', 'curta');

    expect(screen.getByLabelText('Nova senha')).toHaveAccessibleDescription(
      'A senha precisa ter pelo menos 8 caracteres.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
