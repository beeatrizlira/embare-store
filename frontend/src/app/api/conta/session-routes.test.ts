import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cookies } from 'next/headers';
import { createCookieJar } from '@/lib/testing/cookie-jar';
import { POST as entrar } from './entrar/route';
import { GET as sairGet, POST as sairPost } from './sair/route';
import { GET as sessao } from './sessao/route';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));

const STORE = 'http://loja.test';
let fetchMock: ReturnType<typeof vi.fn>;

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

function post(path: string, body?: unknown, origin = STORE) {
  return new Request(`${STORE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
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

describe('POST /api/conta/entrar', () => {
  it('login certo grava o cookie e devolve { ok: true } sem o JWT', async () => {
    const jar = useJar();
    strapiResponds(200, { jwt: 'jwt-da-cliente' });

    const response = await entrar(
      post('/api/conta/entrar', { email: 'ana@exemplo.com', password: 'senha-boa-1', role: 'admin' }),
    );

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://strapi.test/api/conta/entrar');
    expect(JSON.parse(String(init.body))).toEqual({ email: 'ana@exemplo.com', password: 'senha-boa-1' });
    const text = await response.text();
    expect(response.status).toBe(200);
    expect(JSON.parse(text)).toEqual({ ok: true });
    expect(text).not.toContain('jwt-da-cliente');
    expect(jar.setCookieHeader()).toContain('embare_sessao=jwt-da-cliente');
    expect(jar.setCookieHeader()).toContain('HttpOnly');
  });

  it('login errado não grava cookie e repassa o código', async () => {
    const jar = useJar();
    strapiResponds(401, { error: { code: 'invalid_credentials' } });

    const response = await entrar(post('/api/conta/entrar', { email: 'ana@exemplo.com', password: 'errada' }));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'invalid_credentials' });
    expect(jar.setCookieHeader()).toBeNull();
  });

  it('Origin de outro site → 403 sem cookie e sem chamar o Strapi', async () => {
    const jar = useJar();

    const response = await entrar(post('/api/conta/entrar', { email: 'a@b.com', password: 'x' }, 'https://outro.site'));

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(jar.setCookieHeader()).toBeNull();
  });
});

describe('/api/conta/sair', () => {
  function expectSessionCleared(jar: ReturnType<typeof createCookieJar>) {
    const header = jar.setCookieHeader() ?? '';
    expect(header).toContain('embare_sessao=;');
    expect(header).toContain('Path=/');
    expect(header).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  }

  it('GET com voltar apaga o cookie e redireciona para /entrar com o voltar', async () => {
    const jar = useJar('embare_sessao=jwt-vencido');

    const response = await sairGet(new Request(`${STORE}/api/conta/sair?voltar=/minha-conta/dados`));

    expectSessionCleared(jar);
    expect(response.status).toBe(307);
    const location = new URL(response.headers.get('location') ?? '');
    expect(location.origin).toBe(STORE);
    expect(location.pathname).toBe('/entrar');
    expect(location.searchParams.get('voltar')).toBe('/minha-conta/dados');
  });

  it('GET com voltar de outro site leva a /entrar?voltar=/minha-conta', async () => {
    useJar('embare_sessao=jwt-vencido');

    const response = await sairGet(new Request(`${STORE}/api/conta/sair?voltar=//site.com`));

    const location = new URL(response.headers.get('location') ?? '');
    expect(location.pathname).toBe('/entrar');
    expect(location.searchParams.get('voltar')).toBe('/minha-conta');
  });

  it('POST apaga o cookie e redireciona para a página inicial', async () => {
    const jar = useJar('embare_sessao=jwt-da-cliente');

    const response = await sairPost(post('/api/conta/sair'));

    expectSessionCleared(jar);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(`${STORE}/`);
  });

  it('POST de outro site → 403 sem apagar o cookie', async () => {
    const jar = useJar('embare_sessao=jwt-da-cliente');

    const response = await sairPost(post('/api/conta/sair', undefined, 'https://outro.site'));

    expect(response.status).toBe(403);
    expect(jar.setCookieHeader()).toBeNull();
  });
});

describe('GET /api/conta/sessao', () => {
  it('com o cookie da sessão → { logado: true }, sem cache', async () => {
    useJar('embare_sessao=jwt-da-cliente');

    const response = await sessao();

    expect(await response.json()).toEqual({ logado: true });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('sem o cookie da sessão → { logado: false }', async () => {
    useJar();

    const response = await sessao();

    expect(await response.json()).toEqual({ logado: false });
  });
});
