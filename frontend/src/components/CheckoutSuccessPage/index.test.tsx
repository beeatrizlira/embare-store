import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCheckoutStatus } from '@/services/Strapi/Checkout';
import CheckoutSuccessPage from '.';

const clearCart = vi.fn();
const TOKEN = 'Xk3_pQ9-aB7cD2eF4gH6iJ';
let searchParams = new URLSearchParams(`pedido=${TOKEN}`);

vi.mock('next/navigation', () => ({ useSearchParams: () => searchParams }));
vi.mock('@/services/Strapi/Checkout', () => ({ getCheckoutStatus: vi.fn() }));
vi.mock('@/store/cart', () => ({
  useCartStore: (selector: (state: { clearCart: () => void }) => unknown) => selector({ clearCart }),
}));

const getStatus = vi.mocked(getCheckoutStatus);

const found = (status: string, paymentStatus: string) => ({
  found: true as const,
  status: { orderNumber: 'PED-123', status, paymentStatus, paymentMethod: 'pix' as const, total: 110 },
});

async function renderPage(ms = 0) {
  render(<CheckoutSuccessPage />);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
  return screen.getByRole('status');
}

beforeEach(() => {
  vi.useFakeTimers();
  getStatus.mockReset();
  clearCart.mockReset();
  searchParams = new URLSearchParams(`pedido=${TOKEN}`);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('CheckoutSuccessPage', () => {
  it('ASA-21: consulta o status pelo token do parametro pedido da URL', async () => {
    getStatus.mockResolvedValue(found('pending_payment', 'unpaid'));

    await renderPage();

    expect(getStatus).toHaveBeenCalledWith(TOKEN);
  });

  it('ASA-21: com pedido na URL mostra confirmando e depois confirmado', async () => {
    getStatus.mockResolvedValueOnce(found('pending_payment', 'unpaid')).mockResolvedValue(found('paid', 'paid'));

    const status = await renderPage();
    expect(within(status).getByText('Estamos confirmando seu pagamento')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });

    expect(within(status).getByText('Pedido confirmado')).toBeInTheDocument();
    expect(getStatus).toHaveBeenLastCalledWith(TOKEN);
  });

  it('PAY-19 e PAY-20: pedido pago mostra confirmado com o numero e esvazia o carrinho', async () => {
    getStatus.mockResolvedValue(found('paid', 'paid'));

    const status = await renderPage();

    expect(within(status).getByText('Pedido confirmado')).toBeInTheDocument();
    expect(within(status).getByText(/PED-123/)).toBeInTheDocument();
    expect(clearCart).toHaveBeenCalledTimes(1);
  });

  it('PAY-18: pagamento pendente mostra confirmando e mantem o carrinho', async () => {
    getStatus.mockResolvedValue(found('pending_payment', 'unpaid'));

    const status = await renderPage();

    expect(within(status).getByText('Estamos confirmando seu pagamento')).toBeInTheDocument();
    expect(within(status).getByText(/PED-123/)).toBeInTheDocument();
    expect(clearCart).not.toHaveBeenCalled();
  });

  it('PAY-21: pagamento nao concluido mostra o aviso, link para o carrinho e mantem o carrinho', async () => {
    getStatus.mockResolvedValue(found('payment_failed', 'failed'));

    const status = await renderPage();

    expect(within(status).getByText('Pagamento não concluído')).toBeInTheDocument();
    expect(within(status).getByText(/PED-123/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar ao carrinho' })).toHaveAttribute('href', '/carrinho');
    expect(clearCart).not.toHaveBeenCalled();
  });

  it('PAY-22: pendente depois de 60 segundos mostra o aviso de demora', async () => {
    getStatus.mockResolvedValue(found('pending_payment', 'unpaid'));

    const status = await renderPage(60_000);

    expect(
      within(status).getByText(
        'Ainda não recebemos a confirmação do pagamento. Se você já pagou, aguarde alguns minutos e atualize a página.',
      ),
    ).toBeInTheDocument();
    expect(within(status).getByText(/PED-123/)).toBeInTheDocument();
    expect(clearCart).not.toHaveBeenCalled();
  });

  it('ASA-22: token desconhecido mostra pedido nao encontrado', async () => {
    getStatus.mockResolvedValue({ found: false });

    const status = await renderPage();

    expect(within(status).getByText('Não encontramos este pedido.')).toBeInTheDocument();
  });

  it('ASA-22: sem pedido mostra pedido nao encontrado sem consultar', async () => {
    searchParams = new URLSearchParams();

    const status = await renderPage();

    expect(within(status).getByText('Não encontramos este pedido.')).toBeInTheDocument();
    expect(getStatus).not.toHaveBeenCalled();
  });

  it('ASA-22: so com session_id mostra pedido nao encontrado sem consultar', async () => {
    searchParams = new URLSearchParams('session_id=cs_test_1');

    const status = await renderPage();

    expect(within(status).getByText('Não encontramos este pedido.')).toBeInTheDocument();
    expect(getStatus).not.toHaveBeenCalled();
  });

  it('PAY-26: a regiao de status e anunciada a leitores de tela', async () => {
    getStatus.mockResolvedValue(found('pending_payment', 'unpaid'));

    const status = await renderPage();

    expect(status).toHaveAttribute('aria-live', 'polite');
  });
});
