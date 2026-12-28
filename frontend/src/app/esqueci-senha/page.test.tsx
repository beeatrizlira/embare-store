import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ForgotPasswordPage, { metadata } from './page';

vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));

describe('página /esqueci-senha', () => {
  it('mostra o título e o formulário', () => {
    render(<ForgotPasswordPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Esqueci minha senha' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar link' })).toBeInTheDocument();
    expect(metadata.title).toBe('Esqueci minha senha — Embare Pearls');
  });
});
