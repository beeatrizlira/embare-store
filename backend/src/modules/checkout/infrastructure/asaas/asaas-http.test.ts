import { describe, expect, it } from 'vitest';
import { PaymentProviderRejectedError, PaymentProviderUnavailableError } from '../../application/ports';
import { asaasRequest, type AsaasHttpConfig } from './asaas-http';

const API_KEY = '$aact_CHAVE_MARCADORA_123';
const CPF = '98765432100';
const SENT_BODY = { customerData: { cpfCnpj: CPF, name: 'Cliente Marcadora' } };

interface Call {
  url: string;
  init: RequestInit;
}

function fakeFetch(respond: (call: Call) => Promise<Response> | Response) {
  const calls: Call[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const call = { url: String(input), init: init ?? {} };
    calls.push(call);
    return respond(call);
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const config = (fetchImpl: typeof fetch, environment: AsaasHttpConfig['environment'] = 'sandbox'): AsaasHttpConfig => ({
  apiKey: API_KEY,
  environment,
  fetch: fetchImpl,
});

async function caught(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error('esperava uma exceção');
}

describe('asaasRequest', () => {
  it('sandbox usa https://api-sandbox.asaas.com/v3 com access_token e User-Agent', async () => {
    const { calls, fetchImpl } = fakeFetch(() => json(200, { id: 'chk_1' }));

    await asaasRequest(config(fetchImpl, 'sandbox'), { method: 'POST', path: '/checkouts', body: SENT_BODY, timeoutMs: 10_000 });

    expect(calls[0].url).toBe('https://api-sandbox.asaas.com/v3/checkouts');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.body).toBe(JSON.stringify(SENT_BODY));
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get('access_token')).toBe(API_KEY);
    expect(headers.get('User-Agent')).toBe('embare-store');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
  });

  it('production usa https://api.asaas.com/v3', async () => {
    const { calls, fetchImpl } = fakeFetch(() => json(200, { data: [] }));

    await asaasRequest(config(fetchImpl, 'production'), { method: 'GET', path: '/payments?limit=100', timeoutMs: 5_000 });

    expect(calls[0].url).toBe('https://api.asaas.com/v3/payments?limit=100');
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].init.body).toBeUndefined();
  });

  it('devolve o JSON da resposta de sucesso', async () => {
    const { fetchImpl } = fakeFetch(() => json(200, { id: 'chk_1', link: 'https://asaas.test/c/chk_1' }));

    const result = await asaasRequest(config(fetchImpl), { method: 'POST', path: '/checkouts', body: {}, timeoutMs: 10_000 });

    expect(result).toEqual({ id: 'chk_1', link: 'https://asaas.test/c/chk_1' });
  });

  it('ASA-33: 400 vira PaymentProviderRejectedError com os códigos de erro do Asaas', async () => {
    const { fetchImpl } = fakeFetch(() =>
      json(400, {
        errors: [
          { code: 'invalid_phoneNumber', description: 'O campo phoneNumber é inválido.' },
          { code: 'invalid_cpfCnpj', description: `CPF ${CPF} inválido.` },
        ],
      }),
    );

    const error = await caught(
      asaasRequest(config(fetchImpl), { method: 'POST', path: '/checkouts', body: SENT_BODY, timeoutMs: 10_000 }),
    );

    expect(error).toBeInstanceOf(PaymentProviderRejectedError);
    expect(error.message).toContain('400');
    expect(error.message).toContain('invalid_phoneNumber');
    expect(error.message).toContain('invalid_cpfCnpj');
  });

  it.each([401, 403, 500, 503])('ASA-32: %i vira PaymentProviderUnavailableError com o status HTTP', async (status) => {
    const { fetchImpl } = fakeFetch(() => json(status, { errors: [{ code: 'unauthorized', description: 'x' }] }));

    const error = await caught(
      asaasRequest(config(fetchImpl), { method: 'POST', path: '/checkouts', body: SENT_BODY, timeoutMs: 10_000 }),
    );

    expect(error).toBeInstanceOf(PaymentProviderUnavailableError);
    expect(error.message).toContain(String(status));
  });

  it('ASA-32: timeout vira PaymentProviderUnavailableError', async () => {
    const { calls, fetchImpl } = fakeFetch(
      ({ init }) =>
        new Promise<Response>((_, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );

    const error = await caught(
      asaasRequest(config(fetchImpl), { method: 'POST', path: '/checkouts', body: SENT_BODY, timeoutMs: 20 }),
    );

    expect(calls).toHaveLength(1);
    expect(error).toBeInstanceOf(PaymentProviderUnavailableError);
    expect(error.message).toContain('tempo esgotado');
  });

  it('ASA-32: falha de rede vira PaymentProviderUnavailableError com a causa', async () => {
    const { fetchImpl } = fakeFetch(() => {
      throw Object.assign(new TypeError('fetch failed'), {
        cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }),
      });
    });

    const error = await caught(
      asaasRequest(config(fetchImpl), { method: 'POST', path: '/checkouts', body: SENT_BODY, timeoutMs: 10_000 }),
    );

    expect(error).toBeInstanceOf(PaymentProviderUnavailableError);
    expect(error.message).toContain('ECONNREFUSED');
  });

  it('resposta de sucesso com JSON inválido vira PaymentProviderUnavailableError', async () => {
    const { fetchImpl } = fakeFetch(() => new Response('<html>oops</html>', { status: 200 }));

    const error = await caught(
      asaasRequest(config(fetchImpl), { method: 'POST', path: '/checkouts', body: SENT_BODY, timeoutMs: 10_000 }),
    );

    expect(error).toBeInstanceOf(PaymentProviderUnavailableError);
  });

  it('ASA-34: nenhuma mensagem de erro contém a chave de API nem o corpo enviado', async () => {
    const scenarios: Array<() => Response> = [
      () => json(400, { errors: [{ code: 'invalid_cpfCnpj', description: `CPF ${CPF} da chave ${API_KEY}` }] }),
      () => json(401, { errors: [{ code: 'invalid_access_token', description: API_KEY }] }),
      () => json(500, { message: `${API_KEY} ${CPF}` }),
      () => new Response(`${API_KEY} ${CPF}`, { status: 200 }),
      () => {
        throw new TypeError(`fetch failed ${API_KEY} ${CPF}`);
      },
    ];

    for (const respond of scenarios) {
      const { fetchImpl } = fakeFetch(respond);
      const error = await caught(
        asaasRequest(config(fetchImpl), { method: 'POST', path: '/checkouts', body: SENT_BODY, timeoutMs: 10_000 }),
      );

      expect(error).toBeInstanceOf(Error);
      expect(error.message).not.toContain(API_KEY);
      expect(error.message).not.toContain(CPF);
      expect(error.message).not.toContain('Cliente Marcadora');
    }
  });
});
