import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCartStore } from '@/store/cart';
import CartPage from '.';

const ADDRESS = {
  zipcode: '01001-000',
  street: 'Praça da Sé',
  number: '100',
  complement: '',
  neighborhood: 'Sé',
  city: 'São Paulo',
  state: 'SP',
};

vi.mock('@/components/CustomerDataForm', () => ({
  default: ({ initialValue, onSubmit }: { initialValue: unknown; onSubmit: (value: unknown) => void }) => (
    <button type="button" onClick={() => onSubmit(initialValue ?? { name: 'Cliente', cpf: '529.982.247-25', phone: '(11) 99999-8888' })}>
      salvar dados
    </button>
  ),
}));

vi.mock('@/components/AddressForm', () => ({
  default: ({ initialValue, onSubmit }: { initialValue: unknown; onSubmit: (value: unknown) => void }) => (
    <button type="button" onClick={() => onSubmit(initialValue ?? ADDRESS)}>
      salvar endereco
    </button>
  ),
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
  shippingAddress: { ...ADDRESS, zipcode: '01001000' },
};

const EMAIL_LABEL = 'E-mail de confirmacao';

let fetchMock: ReturnType<typeof vi.fn>;
let resolveProfile: (response: Response) => void;

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function checkoutBody() {
  const call = fetchMock.mock.calls.find(([url]) => url === '/api/checkout');
  if (!call) throw new Error('POST /api/checkout não foi chamado');
  return JSON.parse(String((call[1] as RequestInit).body));
}

async function finishCheckout() {
  await userEvent.click(screen.getByRole('button', { name: 'salvar dados' }));
  await userEvent.click(screen.getByRole('button', { name: 'salvar endereco' }));
  await userEvent.click(screen.getByRole('button', { name: 'escolher frete' }));
  await userEvent.click(screen.getByRole('radio', { name: /^Pix/ }));
  await userEvent.click(screen.getByRole('button', { name: /Ir para pagamento/ }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/checkout', expect.anything()));
}

beforeEach(() => {
  fetchMock = vi.fn((url: string) => {
    if (url === '/api/conta/perfil') return new Promise<Response>((resolve) => (resolveProfile = resolve));
    return Promise.resolve(json({ error: { message: 'Pagamento indisponível no teste.' } }, 502));
  });
  vi.stubGlobal('fetch', fetchMock);
  useCartStore.setState({
    hydrated: true,
    items: [{ key: 'colar', productId: 7, documentId: 'colar', name: 'Colar Pérola', unitPrice: 180, quantity: 1 }],
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  useCartStore.setState({ items: [] });
});

describe('CONTA-34: carrinho com conta', () => {
  it('logada esconde o campo de e-mail, mostra o e-mail da conta e o pedido sai com ele, mesmo com outro e-mail digitado antes', async () => {
    render(<CartPage />);
    await userEvent.type(screen.getByLabelText(EMAIL_LABEL), 'digitado@exemplo.com');

    resolveProfile(json(profile, 200));

    expect(await screen.findByText('ana@exemplo.com')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByLabelText(EMAIL_LABEL)).not.toBeInTheDocument());
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    await finishCheckout();

    const body = checkoutBody();
    expect(body.customerEmail).toBe('ana@exemplo.com');
    expect(body.recipient_address.email).toBe('ana@exemplo.com');
  });

  it('sem sessão mostra o campo de e-mail e o pedido sai com o e-mail digitado', async () => {
    render(<CartPage />);
    resolveProfile(json({ error: 'unauthorized' }, 401));

    expect(await screen.findByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar?voltar=/carrinho');
    await userEvent.type(screen.getByLabelText(EMAIL_LABEL), 'cliente@teste.local');

    await finishCheckout();

    const body = checkoutBody();
    expect(body.customerEmail).toBe('cliente@teste.local');
    expect(body.recipient_address.email).toBe('cliente@teste.local');
  });
});
