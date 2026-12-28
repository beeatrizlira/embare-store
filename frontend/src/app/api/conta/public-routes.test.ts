import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as cadastro } from './cadastro/route';
import { POST as confirmar } from './confirmar/route';
import { POST as reenviarConfirmacao } from './reenviar-confirmacao/route';
import { POST as esqueciSenha } from './esqueci-senha/route';
import { POST as novaSenha } from './nova-senha/route';

const STORE = 'http://loja.test';
let fetchMock: ReturnType<typeof vi.fn>;

function strapiResponds(status: number, body: unknown) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

function postRequest(route: string, body: unknown) {
  return new Request(`${STORE}/api/conta/${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: STORE },
    body: JSON.stringify(body),
  });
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

const extra = { role: 'admin', confirmed: true, blocked: false };

const routes = [
  {
    name: 'cadastro',
    handler: cadastro,
    body: { name: 'Ana', email: 'ana@exemplo.com', password: 'senha-boa-1' },
    fieldError: { email: 'invalid_email' },
  },
  {
    name: 'confirmar',
    handler: confirmar,
    body: { confirmation: 'token-1' },
    fieldError: { confirmation: 'required' },
  },
  {
    name: 'reenviar-confirmacao',
    handler: reenviarConfirmacao,
    body: { email: 'ana@exemplo.com' },
    fieldError: { email: 'invalid_email' },
  },
  {
    name: 'esqueci-senha',
    handler: esqueciSenha,
    body: { email: 'ana@exemplo.com' },
    fieldError: { email: 'invalid_email' },
  },
  {
    name: 'nova-senha',
    handler: novaSenha,
    body: { code: 'codigo-1', password: 'senha-nova-1', passwordConfirmation: 'senha-nova-1' },
    fieldError: { passwordConfirmation: 'passwords_differ' },
  },
];

describe.each(routes)('POST /api/conta/$name', ({ name, handler, body, fieldError }) => {
  it('repassa só os campos da rota para a rota certa do Strapi e responde { ok: true }', async () => {
    strapiResponds(200, { ok: true });

    const response = await handler(postRequest(name, { ...body, ...extra }));

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`http://strapi.test/api/conta/${name}`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual(body);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('erros de campo chegam como { error: "validation", fields }', async () => {
    strapiResponds(400, { error: { code: 'validation', fields: fieldError } });

    const response = await handler(postRequest(name, body));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'validation', fields: fieldError });
  });
});
