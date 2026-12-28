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
