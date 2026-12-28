import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RegisterForm from './RegisterForm';

let fetchMock: ReturnType<typeof vi.fn>;

function apiResponds(status: number, body: unknown) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

async function fill({ name = 'Maria Silva', email = 'maria@exemplo.com', password = 'senha-segura' } = {}) {
  if (name) await userEvent.type(screen.getByLabelText('Nome'), name);
  if (email) await userEvent.type(screen.getByLabelText('E-mail'), email);
  if (password) await userEvent.type(screen.getByLabelText('Senha'), password);
}

async function submit() {
  await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formulário de cadastro', () => {
  it('envia nome, e-mail e senha e mostra o aviso de confirmação com o e-mail', async () => {
    apiResponds(200, { ok: true });
    render(<RegisterForm />);

    await fill();
    await submit();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/conta/cadastro');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ name: 'Maria Silva', email: 'maria@exemplo.com', password: 'senha-segura' });
    expect(
      await screen.findByText(
        'Enviamos um link de confirmação para maria@exemplo.com. Abra o e-mail para ativar sua conta.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Criar conta' })).not.toBeInTheDocument();
  });

  it('mostra o texto de consentimento com os links dos termos e da política', () => {
    render(<RegisterForm />);

    const consent = screen.getByText((_, element) =>
      element?.tagName === 'P' &&
      element.textContent ===
        'Ao criar sua conta, você concorda com os Termos e Condições e a Política de Privacidade.',
    );
    expect(consent).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Termos e Condições' })).toHaveAttribute('href', '/termos-e-condicoes');
    expect(screen.getByRole('link', { name: 'Política de Privacidade' })).toHaveAttribute(
      'href',
      '/politica-de-privacidade',
    );
  });

  it('tem o link "Já tem conta? Entrar" para /entrar', () => {
    render(<RegisterForm />);

    expect(screen.getByText('Já tem conta?')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar');
  });

  it('com nome vazio ou só com espaços mostra "Informe seu nome." sem enviar e foca o campo', async () => {
    render(<RegisterForm />);

    await fill({ name: '   ' });
    await submit();

    const name = screen.getByLabelText('Nome');
    expect(name).toHaveAccessibleDescription('Informe seu nome.');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com e-mail sem formato válido mostra "Informe um e-mail válido." sem enviar', async () => {
    render(<RegisterForm />);

    await fill({ email: 'maria@exemplo' });
    await submit();

    const email = screen.getByLabelText('E-mail');
    expect(email).toHaveAccessibleDescription('Informe um e-mail válido.');
    expect(email).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com senha de 7 caracteres mostra "A senha precisa ter pelo menos 8 caracteres." sem enviar', async () => {
    render(<RegisterForm />);

    await fill({ password: '1234567' });
    await submit();

    const password = screen.getByLabelText('Senha');
    expect(password).toHaveAccessibleDescription('A senha precisa ter pelo menos 8 caracteres.');
    expect(password).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com senha de 73 caracteres mostra "A senha pode ter no máximo 72 caracteres." sem enviar', async () => {
    render(<RegisterForm />);

    await fill({ password: 'a'.repeat(73) });
    await submit();

    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('A senha pode ter no máximo 72 caracteres.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('aceita senha de 8 caracteres', async () => {
    apiResponds(200, { ok: true });
    render(<RegisterForm />);

    await fill({ password: '12345678' });
    await submit();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('aceita senha de 72 caracteres', async () => {
    apiResponds(200, { ok: true });
    render(<RegisterForm />);

    await fill({ password: 'a'.repeat(72) });
    await submit();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('com vários erros foca o primeiro campo inválido', async () => {
    render(<RegisterForm />);

    await fill({ name: '', email: 'x', password: '1' });
    await submit();

    expect(screen.getByLabelText('Nome')).toHaveFocus();
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('aria-invalid', 'true');
  });

  it('com email_taken mostra a mensagem com links para entrar e recuperar a senha', async () => {
    apiResponds(409, { error: 'email_taken' });
    render(<RegisterForm />);

    await fill();
    await submit();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Já existe uma conta com este e-mail.');
    expect(screen.getByRole('link', { name: 'Entrar com este e-mail' })).toHaveAttribute('href', '/entrar');
    expect(screen.getByRole('link', { name: 'Recuperar a senha' })).toHaveAttribute('href', '/esqueci-senha');
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeInTheDocument();
  });

  it('com senha acima de 72 bytes em UTF-8 mostra a mensagem de senha longa sem enviar', async () => {
    render(<RegisterForm />);

    await fill({ password: 'é'.repeat(37) });
    await submit();

    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('A senha pode ter no máximo 72 caracteres.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com erro de validação do servidor liga a mensagem ao campo e foca nele', async () => {
    apiResponds(400, { error: 'validation', fields: { name: 'required' } });
    render(<RegisterForm />);

    await fill();
    await submit();

    expect(await screen.findByText('Informe seu nome.')).toBeInTheDocument();
    const name = screen.getByLabelText('Nome');
    expect(name).toHaveAccessibleDescription('Informe seu nome.');
    expect(name).toHaveFocus();
  });

  it('com excesso de tentativas mostra a mensagem de limite', async () => {
    apiResponds(429, { error: 'rate_limited' });
    render(<RegisterForm />);

    await fill();
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente de novo em alguns minutos.');
  });

  it('com a loja fora do ar mostra a mensagem de indisponibilidade', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    render(<RegisterForm />);

    await fill();
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível falar com a loja agora. Tente de novo.',
    );
  });

  it('desabilita o botão enquanto envia', async () => {
    let resolve: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise<Response>((done) => (resolve = done)));
    render(<RegisterForm />);

    await fill();
    await submit();

    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeDisabled();
    resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    expect(await screen.findByText(/Enviamos um link de confirmação/)).toBeInTheDocument();
  });
});
