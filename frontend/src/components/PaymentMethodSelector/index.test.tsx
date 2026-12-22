import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import PaymentMethodSelector from '.';

function renderSelector(value: 'pix' | 'card' | null = null, onChange = vi.fn()) {
  render(<PaymentMethodSelector subtotal={180} shippingPrice={15} value={value} onChange={onChange} />);
  return onChange;
}

describe('PaymentMethodSelector', () => {
  it('PAY-01: agrupa as opcoes Pix e Cartao de credito num fieldset com legenda', () => {
    renderSelector();

    const group = screen.getByRole('group', { name: 'Forma de pagamento' });
    expect(within(group).getByRole('radio', { name: /^Pix/ })).not.toBeChecked();
    expect(within(group).getByRole('radio', { name: /^Cartão de crédito/ })).not.toBeChecked();
  });

  it('PAY-01 e ASA-10: mostra o total de cada forma de pagamento e o cartao em ate 6x sem juros', () => {
    renderSelector();

    expect(screen.getByRole('radio', { name: /^Pix/ })).toHaveAccessibleName(/R\$\s186,00/);
    expect(screen.getByRole('radio', { name: /^Cartão de crédito/ })).toHaveAccessibleName(/R\$\s195,00/);
    expect(screen.getByText('em até 6x sem juros')).toBeInTheDocument();
  });

  it('avisa a forma escolhida', async () => {
    const onChange = renderSelector();

    await userEvent.click(screen.getByRole('radio', { name: /^Pix/ }));

    expect(onChange).toHaveBeenCalledWith('pix');
  });

  it('PAY-02: com Pix selecionado mostra o desconto e o total com desconto', () => {
    renderSelector('pix');

    expect(screen.getByRole('radio', { name: /^Pix/ })).toBeChecked();
    expect(screen.getByText('Desconto Pix (5%)').nextSibling).toHaveTextContent(/-\s?R\$\s9,00/);
    expect(screen.getByText('Total no Pix').nextSibling).toHaveTextContent(/R\$\s186,00/);
  });

  it('nao mostra o desconto Pix com cartao selecionado', () => {
    renderSelector('card');

    expect(screen.queryByText('Desconto Pix (5%)')).not.toBeInTheDocument();
  });
});
