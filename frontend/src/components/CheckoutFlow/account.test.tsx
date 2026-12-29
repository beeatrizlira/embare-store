import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutFlow from '.';

const formProps = vi.hoisted(() => ({ customer: [] as unknown[], address: [] as unknown[] }));

vi.mock('@/components/CustomerDataForm', () => ({
  default: ({ initialValue, onSubmit }: { initialValue: unknown; onSubmit: (value: unknown) => void }) => {
    formProps.customer.push(initialValue);
    return (
      <button type="button" onClick={() => onSubmit(initialValue ?? { name: 'Cliente', cpf: '1', phone: '2' })}>
        salvar dados
      </button>
    );
  },
}));

vi.mock('@/components/AddressForm', () => ({
  default: ({ initialValue, onSubmit }: { initialValue: unknown; onSubmit: (value: unknown) => void }) => {
    formProps.address.push(initialValue);
    return (
      <button type="button" onClick={() => onSubmit(initialValue)}>
        salvar endereco
      </button>
    );
  },
}));

vi.mock('@/components/ShippingOptions', () => ({
  default: ({ onSelect }: { onSelect: (value: unknown) => void }) => (
    <button type="button" onClick={() => onSelect({ id: 1, name: 'PAC', carrier: 'Correios', price: 15, deadline: 5 })}>
      escolher frete
    </button>
  ),
}));

const profile = {
  email: 'ana@exemplo.com',
  fullName: 'Ana Souza',
  phone: '11999998888',
  cpf: '52998224725',
  shippingAddress: {
    zipcode: '01001000',
    street: 'Praça da Sé',
    number: '100',
    complement: '',
    neighborhood: 'Sé',
    city: 'São Paulo',
    state: 'SP',
  },
};

let fetchMock: ReturnType<typeof vi.fn>;

function renderFlow(props: { customerEmail?: string; onAccountEmail?: (email: string) => void } = {}) {
  const onCheckout = vi.fn().mockResolvedValue(undefined);
  render(
    <CheckoutFlow
      customerEmail={props.customerEmail ?? ''}
      subtotal={180}
      orderItems={[{ productId: 1, quantity: 1 }]}
      isStartingCheckout={false}
      checkoutError=""
      onCheckout={onCheckout}
      onAccountEmail={props.onAccountEmail}
    />,
  );
  return onCheckout;
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  formProps.customer.length = 0;
  formProps.address.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CheckoutFlow com conta', () => {
  it('busca /api/conta/perfil ao abrir', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(profile), { status: 200 }));

    renderFlow();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/conta/perfil', { cache: 'no-store' }));
  });

  it('com perfil preenche nome, CPF, telefone e endereço salvos', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(profile), { status: 200 }));

    renderFlow();
    await screen.findByText('ana@exemplo.com');
    await userEvent.click(screen.getByRole('button', { name: 'salvar dados' }));

    expect(formProps.customer.at(-1)).toEqual({ name: 'Ana Souza', cpf: '529.982.247-25', phone: '(11) 99999-8888' });
    expect(formProps.address.at(-1)).toEqual({
      zipcode: '01001-000',
      street: 'Praça da Sé',
      number: '100',
      complement: '',
      neighborhood: 'Sé',
      city: 'São Paulo',
      state: 'SP',
    });
  });

  it('com perfil mostra o e-mail da conta sem edição, avisa quem usa o fluxo e esconde "Já tem conta? Entrar"', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(profile), { status: 200 }));
    const onAccountEmail = vi.fn();

    renderFlow({ onAccountEmail });

    expect(await screen.findByText('ana@exemplo.com')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('ana@exemplo.com')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(onAccountEmail).toHaveBeenCalledWith('ana@exemplo.com');
    expect(screen.queryByText(/Já tem conta\?/)).not.toBeInTheDocument();
  });

  it('com perfil usa o e-mail da conta para liberar o pagamento', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(profile), { status: 200 }));

    const onCheckout = renderFlow({ customerEmail: '' });
    await screen.findByText('ana@exemplo.com');
    await userEvent.click(screen.getByRole('button', { name: 'salvar dados' }));
    await userEvent.click(screen.getByRole('button', { name: 'salvar endereco' }));
    await userEvent.click(screen.getByRole('button', { name: 'escolher frete' }));
    await userEvent.click(screen.getByRole('radio', { name: /^Pix/ }));

    expect(screen.queryByText('Informe um e-mail válido acima para finalizar o pagamento.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Ir para pagamento/ }));
    expect(onCheckout).toHaveBeenCalled();
  });

  it('perfil com campos vazios não preenche nada', async () => {
    const empty = { email: 'ana@exemplo.com', fullName: '', phone: '', cpf: '', shippingAddress: null };
    fetchMock.mockResolvedValue(new Response(JSON.stringify(empty), { status: 200 }));

    renderFlow();
    await screen.findByText('ana@exemplo.com');
    await userEvent.click(screen.getByRole('button', { name: 'salvar dados' }));

    expect(formProps.customer.at(-1)).toBeNull();
    expect(formProps.address.at(-1)).toBeNull();
  });

  it.each([
    ['sem sessão (401)', () => Promise.resolve(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }))],
    ['loja fora do ar', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('%s mostra "Já tem conta? Entrar" com link para /entrar?voltar=/carrinho, sem preencher nada', async (_, respond) => {
    fetchMock.mockImplementation(respond);
    const onAccountEmail = vi.fn();

    renderFlow({ customerEmail: 'cliente@teste.local', onAccountEmail });

    expect(await screen.findByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar?voltar=/carrinho');
    expect(screen.getByText(/Já tem conta\?/)).toBeInTheDocument();
    expect(onAccountEmail).not.toHaveBeenCalled();
    expect(formProps.customer.every((value) => value === null)).toBe(true);
  });
});
