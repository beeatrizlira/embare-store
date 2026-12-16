import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCheckoutSession, getCheckoutStatus } from './Checkout';

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const checkoutInput = {
  customerEmail: 'cliente@teste.local',
  items: [{ productId: 1, quantity: 1 }],
  shippingServiceId: 2,
  paymentMethod: 'pix' as const,
  address: {
    zipcode: '01001000',
    street: 'Rua A',
    number: '1',
    neighborhood: 'Centro',
    city: 'Sao Paulo',
    state: 'SP',
  },
  customer: { name: 'Cliente', cpf: '12345678909', phone: '11999999999', email: 'cliente@teste.local' },
};

describe('createCheckoutSession', () => {
  it('envia a forma de pagamento e nenhum campo de preco ou total', async () => {
    const fetchMock = mockFetch(200, {
      data: { orderId: 1, orderNumber: 'PED-1', checkoutUrl: 'https://checkout.stripe.test/1' },
    });

    await createCheckoutSession(checkoutInput);

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.paymentMethod).toBe('pix');
    for (const field of ['total', 'subtotal', 'discountTotal', 'pixDiscount', 'shipping_price', 'price']) {
      expect(body).not.toHaveProperty(field);
    }
  });
});

describe('getCheckoutStatus', () => {
  it('PAY-17: consulta a rota de status pela sessao e devolve os dados', async () => {
    const status = {
      orderNumber: 'PED-1',
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentMethod: 'pix',
      total: 110,
    };
    const fetchMock = mockFetch(200, { data: status });

    const result = await getCheckoutStatus('cs_test_abc');

    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/checkout\/status\/cs_test_abc$/);
    expect(result).toEqual({ found: true, status });
  });

  it('PAY-24: devolve nao encontrado quando a API responde 404', async () => {
    mockFetch(404, { data: null, error: { status: 404, message: 'Não encontramos este pedido.' } });

    expect(await getCheckoutStatus('cs_test_abc')).toEqual({ found: false });
  });

  it('lanca erro quando a API falha', async () => {
    mockFetch(500, { data: null, error: { status: 500, message: 'Erro interno.' } });

    await expect(getCheckoutStatus('cs_test_abc')).rejects.toThrow();
  });
});
