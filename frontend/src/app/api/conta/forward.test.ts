import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forwardToStrapi } from './forward';

const STORE = 'http://loja.test';
let fetchMock: ReturnType<typeof vi.fn>;

function strapiResponds(status: number, body: unknown) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

function postRequest(body: unknown, origin: string | null = STORE) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (origin) headers.Origin = origin;
  return new Request(`${STORE}/api/conta/teste`, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function sentToStrapi() {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, init, body: JSON.parse(String(init.body)), headers: new Headers(init.headers) };
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_STRAPI_URL', 'http://strapi.test');
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const options = { path: '/conta/cadastro', fields: ['name', 'email', 'password'] } as const;

describe('forwardToStrapi', () => {
  it('Origin de outro site → 403 sem chamar o Strapi', async () => {
    const response = await forwardToStrapi(postRequest({ email: 'a@b.com' }, 'https://outro.site'), options);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'forbidden' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sem Origin → 403 sem chamar o Strapi', async () => {
    const response = await forwardToStrapi(postRequest({ email: 'a@b.com' }, null), options);

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('repassa só os campos permitidos para a rota do Strapi', async () => {
    strapiResponds(200, { ok: true });

    await forwardToStrapi(
      postRequest({ name: 'Ana', email: 'a@b.com', password: '12345678', role: 'admin', confirmed: true }),
      options,
    );

    const sent = sentToStrapi();
    expect(sent.url).toBe('http://strapi.test/api/conta/cadastro');
    expect(sent.init.method).toBe('POST');
    expect(sent.body).toEqual({ name: 'Ana', email: 'a@b.com', password: '12345678' });
    expect(sent.headers.has('Authorization')).toBe(false);
  });

  it('envia o token como Bearer e usa o método pedido', async () => {
    strapiResponds(200, { data: {} });

    await forwardToStrapi(postRequest({ fullName: 'Ana' }), {
      path: '/clientes/me',
      fields: ['fullName'],
      method: 'PUT',
      token: 'jwt-123',
    });

    const sent = sentToStrapi();
    expect(sent.init.method).toBe('PUT');
    expect(sent.headers.get('Authorization')).toBe('Bearer jwt-123');
  });

  it('corpo que não é JSON vira objeto vazio', async () => {
    strapiResponds(400, { error: { code: 'validation', fields: { email: 'required' } } });

    await forwardToStrapi(postRequest('não é json'), options);

    expect(sentToStrapi().body).toEqual({});
  });

  it('sucesso → { ok: true } sem o JWT e entrega os dados a onSuccess', async () => {
    strapiResponds(200, { jwt: 'segredo-jwt' });
    const onSuccess = vi.fn();

    const response = await forwardToStrapi(postRequest({ email: 'a@b.com', password: '12345678' }), {
      path: '/conta/entrar',
      fields: ['email', 'password'],
      onSuccess,
    });

    const text = await response.text();
    expect(response.status).toBe(200);
    expect(JSON.parse(text)).toEqual({ ok: true });
    expect(text).not.toContain('segredo-jwt');
    expect(onSuccess).toHaveBeenCalledWith({ jwt: 'segredo-jwt' });
  });

  it('erro de validação → 400 { error: "validation", fields }', async () => {
    strapiResponds(400, { error: { code: 'validation', fields: { password: 'password_too_short' } } });

    const response = await forwardToStrapi(postRequest({ password: '123' }), options);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'validation', fields: { password: 'password_too_short' } });
  });

  it('erro com código → mesmo status e { error: código }, sem chamar onSuccess', async () => {
    strapiResponds(409, { error: { code: 'email_taken' } });
    const onSuccess = vi.fn();

    const response = await forwardToStrapi(postRequest({ email: 'a@b.com' }), { ...options, onSuccess });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'email_taken' });
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('429 do Strapi → 429 { error: "rate_limited" }', async () => {
    strapiResponds(429, { data: null, error: { status: 429, name: 'RateLimitError', message: 'Too many requests' } });

    const response = await forwardToStrapi(postRequest({ email: 'a@b.com' }), options);

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: 'rate_limited' });
  });

  it('Strapi fora do ar → 503 { error: "unavailable" }', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    const response = await forwardToStrapi(postRequest({ email: 'a@b.com' }), options);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'unavailable' });
  });

  it('401 ou 403 do Strapi sem código → 401 { error: "unauthorized" }', async () => {
    strapiResponds(403, { data: null, error: { status: 403, name: 'ForbiddenError', message: 'Forbidden' } });

    const response = await forwardToStrapi(postRequest({ password: 'x' }), {
      path: '/conta/excluir',
      fields: ['password'],
      token: 'vencido',
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'unauthorized' });
  });

  it('outra falha do Strapi → 502 { error: "unexpected" }', async () => {
    strapiResponds(500, { data: null, error: { status: 500, name: 'InternalServerError' } });

    const response = await forwardToStrapi(postRequest({ email: 'a@b.com' }), options);

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'unexpected' });
  });
});
