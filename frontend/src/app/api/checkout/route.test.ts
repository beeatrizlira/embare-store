import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cookies } from 'next/headers';
import { createCookieJar } from '@/lib/testing/cookie-jar';
import { POST } from './route';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));

const STORE = 'http://loja.test';
let fetchMock: ReturnType<typeof vi.fn>;

const checkoutBody = {
  customerEmail: 'ana@exemplo.com',
  items: [{ productId: 1, quantity: 2 }],
  shipping_service_id: 3,
  paymentMethod: 'pix',
  recipient_address: {
    zipcode: '01001000',
    street: 'Praça da Sé',
    number: '100',
    complement: 'Apto 1',
    neighborhood: 'Sé',
    city: 'São Paulo',
    state: 'SP',
    name: 'Ana Souza',
    cpf: '52998224725',
    phone: '11999998888',
    email: 'ana@exemplo.com',
  },
};

const success = { data: { orderId: 7, orderNumber: 'EMB-0007', checkoutUrl: 'https://pagamento.test/abc' } };

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function useJar(cookieHeader?: string) {
  vi.mocked(cookies).mockResolvedValue(createCookieJar(cookieHeader).store);
}

function checkoutRequest(body: unknown = checkoutBody, origin = STORE) {
  return new Request(`${STORE}/api/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body),
  });
}

function call(index: number) {
  const [url, init] = fetchMock.mock.calls[index] as [string, RequestInit];
  return {
    url,
    method: init.method,
    body: JSON.parse(String(init.body)),
    authorization: new Headers(init.headers).get('authorization'),
  };
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_STRAPI_URL', 'http://strapi.test');
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  vi.mocked(cookies).mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('POST /api/checkout', () => {
  it('com cookie repassa o corpo ao Strapi com Bearer e devolve a resposta do checkout como veio', async () => {
    useJar('embare_sessao=jwt-da-cliente');
    fetchMock.mockResolvedValueOnce(json(200, success)).mockResolvedValueOnce(json(200, { data: {} }));

    const response = await POST(checkoutRequest());

    expect(call(0)).toEqual({
      url: 'http://strapi.test/api/checkout/session',
      method: 'POST',
      body: checkoutBody,
      authorization: 'Bearer jwt-da-cliente',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(success);
  });

  it('sem cookie repassa sem Bearer e não grava perfil', async () => {
    useJar();
    fetchMock.mockResolvedValueOnce(json(200, success));

    const response = await POST(checkoutRequest());

    expect(call(0).authorization).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await response.json()).toEqual(success);
  });

  it('sucesso com sessão grava nome, telefone, CPF e endereço do pedido em PUT /clientes/me', async () => {
    useJar('embare_sessao=jwt-da-cliente');
    fetchMock.mockResolvedValueOnce(json(200, success)).mockResolvedValueOnce(json(200, { data: {} }));

    await POST(checkoutRequest());

    expect(call(1)).toEqual({
      url: 'http://strapi.test/api/clientes/me',
      method: 'PUT',
      body: {
        fullName: 'Ana Souza',
        phone: '11999998888',
        cpf: '52998224725',
        shippingAddress: {
          zipcode: '01001000',
          street: 'Praça da Sé',
          number: '100',
          complement: 'Apto 1',
          neighborhood: 'Sé',
          city: 'São Paulo',
          state: 'SP',
        },
      },
      authorization: 'Bearer jwt-da-cliente',
    });
  });

  it('falha ao gravar o perfil não muda a resposta do checkout e fica no log sem dados pessoais', async () => {
    useJar('embare_sessao=jwt-vencido');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(json(200, success)).mockResolvedValueOnce(json(401, { error: { status: 401 } }));

    const response = await POST(checkoutRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(success);
    expect(log).toHaveBeenCalledWith('[checkout] falha ao salvar o perfil da conta (401)');
  });

  it('Strapi fora do ar ao gravar o perfil também não muda a resposta do checkout', async () => {
    useJar('embare_sessao=jwt-da-cliente');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(json(200, success)).mockRejectedValueOnce(new TypeError('fetch failed'));

    const response = await POST(checkoutRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(success);
  });

  it('erro do checkout é repassado com o mesmo status e corpo, sem gravar perfil', async () => {
    useJar('embare_sessao=jwt-da-cliente');
    const failure = { data: null, error: { status: 400, name: 'ValidationError', message: 'Produto sem estoque.' } };
    fetchMock.mockResolvedValueOnce(json(400, failure));

    const response = await POST(checkoutRequest());

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(failure);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('repassa ao Strapi o IP da cliente, preferindo x-real-ip e depois o primeiro do x-forwarded-for', async () => {
    vi.stubEnv('STOREFRONT_PROXY_SECRET', 'segredo-do-next');
    useJar();
    fetchMock.mockResolvedValue(json(200, success));

    const forwarded = checkoutRequest();
    forwarded.headers.set('x-forwarded-for', '203.0.113.5, 10.0.0.1');
    await POST(forwarded);

    const real = checkoutRequest();
    real.headers.set('x-real-ip', '198.51.100.9');
    real.headers.set('x-forwarded-for', '203.0.113.5');
    await POST(real);

    const ipOf = (index: number) =>
      new Headers((fetchMock.mock.calls[index] as [string, RequestInit])[1].headers).get('x-storefront-client-ip');
    expect(ipOf(0)).toBe('203.0.113.5');
    expect(ipOf(1)).toBe('198.51.100.9');
  });

  it('Origin de outro site → 403 sem chamar o Strapi', async () => {
    useJar('embare_sessao=jwt-da-cliente');

    const response = await POST(checkoutRequest(checkoutBody, 'https://outro.site'));

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Strapi fora do ar no checkout → 503 unavailable', async () => {
    useJar();
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));

    const response = await POST(checkoutRequest());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'unavailable' });
  });
});
