import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { strapiServerFetch } from './strapi-server';

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function sentRequest(fetchMock: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, init, headers: new Headers(init.headers) };
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_STRAPI_URL', 'http://strapi.test');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('strapiServerFetch', () => {
  it('chama a API do Strapi com o corpo em JSON, sem cache e sem Authorization quando não há token', async () => {
    const fetchMock = mockFetch(200, { ok: true });

    await strapiServerFetch('/conta/cadastro', { method: 'POST', body: { email: 'a@b.com' } });

    const { url, init, headers } = sentRequest(fetchMock);
    expect(url).toBe('http://strapi.test/api/conta/cadastro');
    expect(init.method).toBe('POST');
    expect(init.cache).toBe('no-store');
    expect(init.body).toBe(JSON.stringify({ email: 'a@b.com' }));
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.has('Authorization')).toBe(false);
  });

  it('envia Authorization: Bearer quando recebe o token', async () => {
    const fetchMock = mockFetch(200, { data: {} });

    await strapiServerFetch('/clientes/me', { token: 'jwt-123' });

    const { init, headers } = sentRequest(fetchMock);
    expect(init.method).toBe('GET');
    expect(headers.get('Authorization')).toBe('Bearer jwt-123');
  });

  it('envia o IP da cliente com o segredo do Next quando os dois existem', async () => {
    vi.stubEnv('STOREFRONT_PROXY_SECRET', 'segredo-do-next');
    const fetchMock = mockFetch(200, {});

    await strapiServerFetch('/checkout/session', { method: 'POST', body: {}, clientIp: '203.0.113.5' });

    const { headers } = sentRequest(fetchMock);
    expect(headers.get('x-storefront-secret')).toBe('segredo-do-next');
    expect(headers.get('x-storefront-client-ip')).toBe('203.0.113.5');
  });

  it('sem o segredo ou sem o IP não envia nenhum dos dois cabeçalhos', async () => {
    const fetchMock = mockFetch(200, {});
    await strapiServerFetch('/checkout/session', { method: 'POST', body: {}, clientIp: '203.0.113.5' });

    vi.stubEnv('STOREFRONT_PROXY_SECRET', 'segredo-do-next');
    await strapiServerFetch('/checkout/session', { method: 'POST', body: {} });

    for (const index of [0, 1]) {
      const headers = new Headers((fetchMock.mock.calls[index] as [string, RequestInit])[1].headers);
      expect(headers.has('x-storefront-secret')).toBe(false);
      expect(headers.has('x-storefront-client-ip')).toBe(false);
    }
  });

  it('repassa o status e o JSON da resposta', async () => {
    const body = { error: { code: 'email_taken' } };
    mockFetch(409, body);

    await expect(strapiServerFetch('/conta/cadastro', { method: 'POST', body: {} })).resolves.toEqual({
      status: 409,
      data: body,
    });
  });

  it('devolve data null quando a resposta não tem JSON', async () => {
    mockFetch(204, undefined);

    await expect(strapiServerFetch('/conta/excluir', { method: 'POST' })).resolves.toEqual({
      status: 204,
      data: null,
    });
  });

  it('devolve 503 unavailable quando o Strapi não responde', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    await expect(strapiServerFetch('/conta/entrar', { method: 'POST', body: {} })).resolves.toEqual({
      status: 503,
      data: null,
      error: 'unavailable',
    });
  });
});
