import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import CheckoutFlow from '.';

vi.mock('@/components/CustomerDataForm', () => ({
  default: ({ onSubmit }: { onSubmit: (value: unknown) => void }) => (
    <button type="button" onClick={() => onSubmit({ name: 'Cliente', cpf: '12345678909', phone: '11999999999' })}>
      salvar dados
    </button>
  ),
}));

vi.mock('@/components/AddressForm', () => ({
  default: ({ onSubmit }: { onSubmit: (value: unknown) => void }) => (
    <button
      type="button"
      onClick={() =>
        onSubmit({
          zipcode: '01001000',
          street: 'Rua A',
          number: '1',
          neighborhood: 'Centro',
          city: 'Sao Paulo',
          state: 'SP',
        })
      }
    >
      salvar endereco
    </button>
  ),
}));

vi.mock('@/components/ShippingOptions', () => ({
  default: ({ onSelect }: { onSelect: (value: unknown) => void }) => (
    <button
      type="button"
      onClick={() => onSelect({ id: 1, name: 'PAC', carrier: 'Correios', price: 15, deadline: 5 })}
    >
      escolher frete
    </button>
  ),
}));

async function fillUntilShipping(onCheckout = vi.fn().mockResolvedValue(undefined)) {
  render(
    <CheckoutFlow
      customerEmail="cliente@teste.local"
      subtotal={180}
      orderItems={[{ productId: 1, quantity: 1 }]}
      isStartingCheckout={false}
      checkoutError=""
      onCheckout={onCheckout}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'salvar dados' }));
  await userEvent.click(screen.getByRole('button', { name: 'salvar endereco' }));
  await userEvent.click(screen.getByRole('button', { name: 'escolher frete' }));
  return onCheckout;
}

describe('CheckoutFlow', () => {
  it('PAY-03: mantem o botao de pagamento desabilitado sem forma de pagamento', async () => {
    await fillUntilShipping();

    expect(screen.getByRole('button', { name: /Ir para pagamento/ })).toBeDisabled();
  });

  it('PAY-01: mostra a escolha da forma de pagamento depois do frete', async () => {
    await fillUntilShipping();

    expect(screen.getByRole('group', { name: 'Forma de pagamento' })).toBeInTheDocument();
  });

  it('habilita o botao e envia a forma escolhida', async () => {
    const onCheckout = await fillUntilShipping();

    await userEvent.click(screen.getByRole('radio', { name: /^Pix/ }));
    const button = screen.getByRole('button', { name: /Ir para pagamento/ });
    expect(button).toBeEnabled();
    await userEvent.click(button);

    expect(onCheckout).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: 'pix' }));
  });

  it('nao mostra textos tecnicos sobre o processador de pagamento', async () => {
    await fillUntilShipping();

    expect(screen.queryByText(/Hosted Checkout/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/redirecionamento ao/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Asaas/i)).not.toBeInTheDocument();
  });
});
