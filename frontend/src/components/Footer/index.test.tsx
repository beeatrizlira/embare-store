import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Footer from '.';

describe('Footer', () => {
  it('não tem os links que vieram do template', () => {
    render(<Footer />);

    for (const name of ['Lojas', 'Seja um franqueado', 'Grupo', 'Blog', 'Troca Fácil']) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
  });

  it('mantém os links da loja', () => {
    render(<Footer />);

    expect(screen.getByRole('link', { name: 'Sobre nós' })).toHaveAttribute('href', '/sobre');
    expect(screen.getByRole('link', { name: 'Formas de pagamento' })).toHaveAttribute('href', '/formas-de-pagamento');
    expect(screen.getByRole('link', { name: 'FAQ' })).toHaveAttribute('href', '/faq');
  });

  it('mostra o nome da loja no direitos reservados', () => {
    render(<Footer />);

    expect(screen.getByText(/Embare Pearls\. Todos os direitos reservados\./)).toBeInTheDocument();
    expect(screen.queryByText(/Sua Loja/)).not.toBeInTheDocument();
  });
});
