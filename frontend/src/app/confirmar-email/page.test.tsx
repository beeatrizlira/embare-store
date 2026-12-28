import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { redirect } from 'next/navigation';
import { strapiServerFetch } from '@/lib/strapi-server';
import ConfirmEmailPage, { metadata } from './page';

const REDIRECT = new Error('NEXT_REDIRECT');

vi.mock('next/navigation', () => ({
  redirect: vi.fn(() => {
    throw REDIRECT;
  }),
}));
vi.mock('@/lib/strapi-server', () => ({ strapiServerFetch: vi.fn() }));
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));

const strapiMock = vi.mocked(strapiServerFetch);
const redirectMock = vi.mocked(redirect);

function renderPage(params: Record<string, string | string[]>) {
  return ConfirmEmailPage({ searchParams: Promise.resolve(params) });
}

function expectInvalidLinkWithResendForm() {
  expect(screen.getByText('Link de confirmação inválido ou já usado.')).toBeInTheDocument();
  expect(screen.getByLabelText('E-mail')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Reenviar link de confirmação' })).toBeInTheDocument();
}

beforeEach(() => {
  strapiMock.mockReset();
  redirectMock.mockClear();
});

describe('página /confirmar-email', () => {
  it('com token válido confirma no servidor e leva a /entrar?confirmado=1', async () => {
    strapiMock.mockResolvedValue({ status: 200, data: { ok: true } });

    await expect(renderPage({ confirmation: '1700000000.abc' })).rejects.toBe(REDIRECT);

    expect(strapiMock).toHaveBeenCalledWith('/conta/confirmar', {
      method: 'POST',
      body: { confirmation: '1700000000.abc' },
    });
    expect(redirectMock).toHaveBeenCalledWith('/entrar?confirmado=1');
  });

  it('com token inválido, usado ou vencido mostra o erro e o formulário de reenvio', async () => {
    strapiMock.mockResolvedValue({ status: 400, data: { error: { code: 'invalid_link' } } });

    render(await renderPage({ confirmation: 'usado' }));

    expectInvalidLinkWithResendForm();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it('sem token mostra a mesma mensagem de link inválido sem chamar o backend', async () => {
    render(await renderPage({}));

    expectInvalidLinkWithResendForm();
    expect(strapiMock).not.toHaveBeenCalled();
  });

  it('com a loja fora do ar mostra a mensagem de indisponibilidade', async () => {
    strapiMock.mockResolvedValue({ status: 503, data: null, error: 'unavailable' });

    render(await renderPage({ confirmation: 'abc' }));

    expect(screen.getByText('Não foi possível falar com a loja agora. Tente de novo.')).toBeInTheDocument();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it('com excesso de tentativas mostra a mensagem de limite', async () => {
    strapiMock.mockResolvedValue({ status: 429, data: null });

    render(await renderPage({ confirmation: 'abc' }));

    expect(screen.getByText('Muitas tentativas. Tente de novo em alguns minutos.')).toBeInTheDocument();
  });

  it('define o título da página', () => {
    expect(metadata.title).toBe('Confirmar e-mail — Embare Pearls');
  });
});
