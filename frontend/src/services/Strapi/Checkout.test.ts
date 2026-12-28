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
      data: { orderId: 1, orderNumber: 'PED-1', checkoutUrl: 'https://sandbox.asaas.com/checkoutSession/show/abc' },
    });

    await createCheckoutSession(checkoutInput);

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.paymentMethod).toBe('pix');
    for (const field of ['total', 'subtotal', 'discountTotal', 'pixDiscount', 'shipping_price', 'price']) {
      expect(body).not.toHaveProperty(field);
    }
  });

  it('CONTA-35: posta em /api/checkout do próprio site, que repassa a sessão ao Strapi', async () => {
    const fetchMock = mockFetch(200, {
      data: { orderId: 1, orderNumber: 'PED-1', checkoutUrl: 'https://sandbox.asaas.com/checkoutSession/show/abc' },
    });

    const session = await createCheckoutSession(checkoutInput);

    expect(fetchMock.mock.calls[0][0]).toBe('/api/checkout');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(session.checkoutUrl).toBe('https://sandbox.asaas.com/checkoutSession/show/abc');
  });

  it('erro repassado por /api/checkout vira a mensagem do backend', async () => {
    mockFetch(400, { data: null, error: { status: 400, message: 'Produto sem estoque.' } });

    await expect(createCheckoutSession(checkoutInput)).rejects.toThrow('Produto sem estoque.');
  });
});

const TOKEN = 'Xk3_pQ9-aB7cD2eF4gH6iJ';

describe('getCheckoutStatus', () => {
  it('ASA-21: consulta a rota de status pelo token e devolve os dados', async () => {
    const status = {
      orderNumber: 'PED-1',
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentMethod: 'pix',
      total: 110,
    };
    const fetchMock = mockFetch(200, { data: status });

    const result = await getCheckoutStatus(TOKEN);

    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/checkout\/status\/Xk3_pQ9-aB7cD2eF4gH6iJ$/);
    expect(result).toEqual({ found: true, status });
  });

  it('ASA-21: codifica o token na URL', async () => {
    const fetchMock = mockFetch(404, { data: null });

    await getCheckoutStatus('a/b?c');

    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/checkout\/status\/a%2Fb%3Fc$/);
  });

  it('ASA-22: devolve nao encontrado quando a API responde 404', async () => {
    mockFetch(404, { data: null, error: { status: 404, message: 'Não encontramos este pedido.' } });

    expect(await getCheckoutStatus(TOKEN)).toEqual({ found: false });
  });

  it('lanca erro quando a API falha', async () => {
    mockFetch(500, { data: null, error: { status: 500, message: 'Erro interno.' } });

    await expect(getCheckoutStatus(TOKEN)).rejects.toThrow();
  });
});
