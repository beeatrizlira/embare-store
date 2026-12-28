import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RegisterPage, { metadata } from './page';

vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));

describe('página /cadastro', () => {
  it('mostra o título e o formulário de cadastro', () => {
    render(<RegisterPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Criar conta' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeInTheDocument();
    expect(metadata.title).toBe('Criar conta — Embare Pearls');
  });
});
