import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cookies } from 'next/headers';
import { createCookieJar } from '@/lib/testing/cookie-jar';
import { GET as perfilGet, PUT as perfilPut } from './perfil/route';
import { POST as trocarSenha } from './trocar-senha/route';
import { POST as excluir } from './excluir/route';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));

const STORE = 'http://loja.test';
const SESSION = 'embare_sessao=jwt-da-cliente';
let fetchMock: ReturnType<typeof vi.fn>;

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

function useJar(cookieHeader?: string) {
  const jar = createCookieJar(cookieHeader);
  vi.mocked(cookies).mockResolvedValue(jar.store);
  return jar;
}

function strapiResponds(status: number, body: unknown) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

function send(method: 'POST' | 'PUT', path: string, body: unknown, origin = STORE) {
  return new Request(`${STORE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body),
  });
}

function sentToStrapi() {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return {
    url,
    method: init.method,
    body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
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
});

describe('GET /api/conta/perfil', () => {
  it('sem cookie → 401 sem chamar o Strapi', async () => {
    useJar();

    const response = await perfilGet();

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'unauthorized' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com cookie busca /clientes/me com o token e devolve o perfil', async () => {
    useJar(SESSION);
    strapiResponds(200, { data: profile });

    const response = await perfilGet();

    expect(sentToStrapi()).toMatchObject({
      url: 'http://strapi.test/api/clientes/me',
      method: 'GET',
      authorization: 'Bearer jwt-da-cliente',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(profile);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('token recusado pelo Strapi → 401 unauthorized', async () => {
    useJar(SESSION);
    strapiResponds(401, { data: null, error: { status: 401, name: 'UnauthorizedError' } });

    const response = await perfilGet();

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'unauthorized' });
  });
});

describe('PUT /api/conta/perfil', () => {
  const change = {
    fullName: 'Ana Souza',
    phone: '11999998888',
    cpf: '52998224725',
    shippingAddress: profile.shippingAddress,
  };

  it('repassa só nome, telefone, CPF e endereço com o token e devolve o perfil salvo', async () => {
    useJar(SESSION);
    strapiResponds(200, { data: profile });

    const response = await perfilPut(send('PUT', '/api/conta/perfil', { ...change, email: 'outra@x.com', birthDate: '2000-01-01' }));

    expect(sentToStrapi()).toEqual({
      url: 'http://strapi.test/api/clientes/me',
      method: 'PUT',
      body: change,
      authorization: 'Bearer jwt-da-cliente',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(profile);
  });

  it('sem cookie → 401 sem chamar o Strapi', async () => {
    useJar();

    const response = await perfilPut(send('PUT', '/api/conta/perfil', change));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'unauthorized' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Origin de outro site → 403 sem chamar o Strapi', async () => {
    useJar(SESSION);

    const response = await perfilPut(send('PUT', '/api/conta/perfil', change, 'https://outro.site'));

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('erros de campo do Strapi são repassados', async () => {
    useJar(SESSION);
    strapiResponds(400, { error: { code: 'validation', fields: { cpf: 'invalid_cpf', zipcode: 'invalid_zipcode' } } });

    const response = await perfilPut(send('PUT', '/api/conta/perfil', change));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: 'validation',
      fields: { cpf: 'invalid_cpf', zipcode: 'invalid_zipcode' },
    });
  });

  it('CPF de outra conta → 409 cpf_taken', async () => {
    useJar(SESSION);
    strapiResponds(409, { error: { code: 'cpf_taken' } });

    const response = await perfilPut(send('PUT', '/api/conta/perfil', change));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'cpf_taken' });
  });
});

describe('POST /api/conta/trocar-senha', () => {
  const body = { currentPassword: 'senha-antiga-1', password: 'senha-nova-1', passwordConfirmation: 'senha-nova-1' };

  it('com sucesso troca o cookie pelo JWT novo e responde { ok: true } sem o JWT', async () => {
    const jar = useJar(SESSION);
    strapiResponds(200, { jwt: 'jwt-novo' });

    const response = await trocarSenha(send('POST', '/api/conta/trocar-senha', { ...body, role: 'admin' }));

    expect(sentToStrapi()).toEqual({
      url: 'http://strapi.test/api/conta/trocar-senha',
      method: 'POST',
      body,
      authorization: 'Bearer jwt-da-cliente',
    });
    const text = await response.text();
    expect(response.status).toBe(200);
    expect(JSON.parse(text)).toEqual({ ok: true });
    expect(text).not.toContain('jwt-novo');
    expect(jar.setCookieHeader()).toContain('embare_sessao=jwt-novo');
    expect(jar.setCookieHeader()).toContain('HttpOnly');
  });

  it('senha atual errada → 401 wrong_password sem trocar o cookie', async () => {
    const jar = useJar(SESSION);
    strapiResponds(401, { error: { code: 'wrong_password' } });

    const response = await trocarSenha(send('POST', '/api/conta/trocar-senha', body));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'wrong_password' });
    expect(jar.setCookieHeader()).toBeNull();
  });

  it('erros de campo do Strapi são repassados', async () => {
    useJar(SESSION);
    strapiResponds(400, { error: { code: 'validation', fields: { password: 'password_too_short' } } });

    const response = await trocarSenha(send('POST', '/api/conta/trocar-senha', body));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'validation', fields: { password: 'password_too_short' } });
  });

  it('sem cookie → 401 sem chamar o Strapi', async () => {
    useJar();

    const response = await trocarSenha(send('POST', '/api/conta/trocar-senha', body));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'unauthorized' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Origin de outro site → 403 sem chamar o Strapi', async () => {
    useJar(SESSION);

    const response = await trocarSenha(send('POST', '/api/conta/trocar-senha', body, 'https://outro.site'));

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/conta/excluir', () => {
  it('com sucesso apaga o cookie e responde { ok: true }', async () => {
    const jar = useJar(SESSION);
    strapiResponds(200, { ok: true });

    const response = await excluir(send('POST', '/api/conta/excluir', { password: 'senha-boa-1', confirm: true }));

    expect(sentToStrapi()).toEqual({
      url: 'http://strapi.test/api/conta/excluir',
      method: 'POST',
      body: { password: 'senha-boa-1' },
      authorization: 'Bearer jwt-da-cliente',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    const header = jar.setCookieHeader() ?? '';
    expect(header).toContain('embare_sessao=;');
    expect(header).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  });

  it('senha errada → 401 wrong_password sem apagar o cookie', async () => {
    const jar = useJar(SESSION);
    strapiResponds(401, { error: { code: 'wrong_password' } });

    const response = await excluir(send('POST', '/api/conta/excluir', { password: 'errada' }));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'wrong_password' });
    expect(jar.setCookieHeader()).toBeNull();
  });

  it('excesso de tentativas → 429 rate_limited', async () => {
    useJar(SESSION);
    strapiResponds(429, { error: { status: 429, message: 'Too many requests' } });

    const response = await excluir(send('POST', '/api/conta/excluir', { password: 'errada' }));

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: 'rate_limited' });
  });

  it('sem cookie → 401 sem chamar o Strapi', async () => {
    useJar();

    const response = await excluir(send('POST', '/api/conta/excluir', { password: 'senha-boa-1' }));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'unauthorized' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Origin de outro site → 403 sem chamar o Strapi nem apagar o cookie', async () => {
    const jar = useJar(SESSION);

    const response = await excluir(send('POST', '/api/conta/excluir', { password: 'x' }, 'https://outro.site'));

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(jar.setCookieHeader()).toBeNull();
  });
});
