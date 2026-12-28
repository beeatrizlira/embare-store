import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import AccountError from './error';

describe('erro inesperado em /minha-conta', () => {
  it('mostra que a loja não respondeu e "Tentar de novo" chama reset', async () => {
    const reset = vi.fn();

    render(<AccountError error={new Error('Strapi 500')} reset={reset} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível falar com a loja agora. Tente de novo.');
    expect(screen.queryByText('Strapi 500')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
