import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { notFound } from 'next/navigation';
import { strapiServerFetch } from '@/lib/strapi-server';
import { requireAccount } from '../../account-session';
import OrderDetailPage from './page';
import OrderNotFound from './not-found';

const NOT_FOUND = new Error('NEXT_NOT_FOUND');

vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw NOT_FOUND;
  }),
}));
vi.mock('@/lib/strapi-server', () => ({ strapiServerFetch: vi.fn() }));
vi.mock('../../account-session', () => ({ requireAccount: vi.fn() }));

const fullOrder = {
  orderNumber: 'EMB-0042',
  createdAt: '2026-03-05T15:00:00.000Z',
  status: 'shipped',
  total: 251.9,
  paymentMethod: 'pix',
  items: [
    { productName: 'Colar Pérola', variantDescription: 'Dourado / 45 cm', quantity: 2, lineTotal: 240 },
    { productName: 'Brinco Gota', variantDescription: null, quantity: 1, lineTotal: 60 },
  ],
  subtotal: 300,
  couponCode: 'BEMVINDA',
  couponDiscount: 30,
  pixDiscount: 13.5,
  shippingTotal: 15.4,
  addressLines: ['Praça da Sé, 100 - Apto 1', 'Sé - São Paulo/SP', 'CEP 01001-000'],
  shippingService: 'PAC',
  shippingCarrier: 'Correios',
  shippingDeadline: 5,
  trackingCode: 'BR123456789BR',
};

const plainOrder = {
  ...fullOrder,
  paymentMethod: 'card',
  couponCode: null,
  couponDiscount: 0,
  pixDiscount: 0,
  shippingDeadline: 1,
  trackingCode: null,
};

function strapiReturns(status: number, data: unknown) {
  vi.mocked(strapiServerFetch).mockResolvedValue({ status, data });
}

function renderPage(numero = 'EMB-0042') {
  return OrderDetailPage({ params: Promise.resolve({ numero }) });
}

function row(term: string) {
  const dt = screen.getByText(term, { selector: 'dt' });
  return dt.nextElementSibling;
}

beforeEach(() => {
  vi.mocked(strapiServerFetch).mockReset();
  vi.mocked(notFound).mockClear();
  vi.mocked(requireAccount).mockReset();
  vi.mocked(requireAccount).mockResolvedValue({
    token: 'jwt-da-cliente',
    profile: { email: 'ana@exemplo.com', fullName: '', phone: '', cpf: '', shippingAddress: null },
  });
});

describe('página /minha-conta/pedidos/[numero]', () => {
  it('confere a sessão com o caminho aberto e busca o pedido pelo número com o token', async () => {
    strapiReturns(200, { data: fullOrder });

    render(await renderPage());

    expect(requireAccount).toHaveBeenCalledWith('/minha-conta/pedidos/EMB-0042');
    expect(strapiServerFetch).toHaveBeenCalledWith('/me/pedidos/EMB-0042', { token: 'jwt-da-cliente' });
  });

  it('mostra número, data, status, forma de pagamento, itens, valores, endereço, entrega com prazo e rastreio', async () => {
    strapiReturns(200, { data: fullOrder });

    render(await renderPage());

    expect(screen.getByRole('heading', { level: 1, name: 'Pedido EMB-0042' })).toBeInTheDocument();
    expect(row('Data')).toHaveTextContent('05/03/2026');
    expect(row('Status')).toHaveTextContent('Enviado');
    expect(row('Forma de pagamento')).toHaveTextContent('Pix');

    const items = within(screen.getByRole('list', { name: 'Itens' })).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Colar Pérola');
    expect(items[0]).toHaveTextContent('Dourado / 45 cm');
    expect(items[0]).toHaveTextContent('Quantidade: 2');
    expect(items[0]).toHaveTextContent('R$ 240,00');
    expect(items[1]).toHaveTextContent('Brinco Gota');
    expect(items[1]).toHaveTextContent('Quantidade: 1');
    expect(items[1]).toHaveTextContent('R$ 60,00');

    expect(row('Subtotal')).toHaveTextContent('R$ 300,00');
    expect(row('Desconto do cupom BEMVINDA')).toHaveTextContent('- R$ 30,00');
    expect(row('Desconto Pix')).toHaveTextContent('- R$ 13,50');
    expect(row('Frete')).toHaveTextContent('R$ 15,40');
    expect(row('Total')).toHaveTextContent('R$ 251,90');

    const address = screen.getByRole('region', { name: 'Endereço de entrega' });
    expect(address).toHaveTextContent('Praça da Sé, 100 - Apto 1');
    expect(address).toHaveTextContent('Sé - São Paulo/SP');
    expect(address).toHaveTextContent('CEP 01001-000');

    expect(row('Entrega')).toHaveTextContent('PAC (Correios) — 5 dias úteis');
    expect(row('Código de rastreio')).toHaveTextContent('BR123456789BR');
  });

  it('sem cupom, sem desconto Pix e sem rastreio não mostra essas linhas; cartão e prazo de 1 dia', async () => {
    strapiReturns(200, { data: plainOrder });

    render(await renderPage());

    expect(screen.queryByText(/Desconto do cupom/)).not.toBeInTheDocument();
    expect(screen.queryByText('Desconto Pix')).not.toBeInTheDocument();
    expect(screen.queryByText('Código de rastreio')).not.toBeInTheDocument();
    expect(row('Forma de pagamento')).toHaveTextContent('Cartão de crédito');
    expect(row('Entrega')).toHaveTextContent('PAC (Correios) — 1 dia útil');
  });

  it('404 do backend chama notFound()', async () => {
    strapiReturns(404, { error: { code: 'not_found' } });

    await expect(renderPage('EMB-9999')).rejects.toBe(NOT_FOUND);

    expect(notFound).toHaveBeenCalled();
  });
});

describe('not-found do pedido', () => {
  it('mostra "Pedido não encontrado." com link para os pedidos', () => {
    render(<OrderNotFound />);

    expect(screen.getByRole('heading', { level: 1, name: 'Pedido não encontrado.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver meus pedidos' })).toHaveAttribute('href', '/minha-conta');
  });
});
