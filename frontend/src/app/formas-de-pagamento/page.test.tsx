import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PaymentMethodsPage, { metadata } from './page';

vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));

describe('página de formas de pagamento', () => {
  it('explica o Pix com 5% de desconto e o prazo de 30 minutos', () => {
    render(<PaymentMethodsPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Formas de pagamento' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Pix' })).toBeInTheDocument();
    expect(screen.getByText(/5% de desconto nos produtos/)).toBeInTheDocument();
    expect(screen.getByText(/30 minutos/)).toBeInTheDocument();
  });

  it('explica o cartão de crédito em até 6x sem juros', () => {
    render(<PaymentMethodsPage />);

    expect(screen.getByRole('heading', { level: 2, name: 'Cartão de crédito' })).toBeInTheDocument();
    expect(screen.getByText(/até 6x sem juros/)).toBeInTheDocument();
  });

  it('tem o título da aba', () => {
    expect(metadata.title).toBe('Formas de pagamento — Embare Pearls');
  });
});
