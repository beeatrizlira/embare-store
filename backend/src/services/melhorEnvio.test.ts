import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findShipmentOrder, purchaseLabel } from './melhorEnvio';

const ORDER_ID = '9a1b2c3d-0000-4000-8000-000000000001';
let fetchMock: ReturnType<typeof vi.fn>;

const respond = (status: number, body: unknown) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

beforeEach(() => {
  vi.stubEnv('MELHOR_ENVIO_TOKEN', 'token-de-teste');
  vi.stubEnv('MELHOR_ENVIO_FROM_EMAIL', 'loja@teste.local');
  vi.stubEnv('MELHOR_ENVIO_SANDBOX', 'true');
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('findShipmentOrder', () => {
  it('PED-39: consulta o envio por GET e devolve o estado e as datas', async () => {
    fetchMock.mockResolvedValue(
      respond(200, {
        id: ORDER_ID,
        status: 'released',
        paid_at: '2026-12-28 10:00:00',
        generated_at: null,
        canceled_at: null,
        expired_at: null,
        to: { name: 'Cliente', document: '12345678909' },
      }),
    );

    const state = await findShipmentOrder(ORDER_ID);

    expect(state).toEqual({ status: 'released', paid_at: '2026-12-28 10:00:00', generated_at: null, canceled_at: null, expired_at: null });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://sandbox.melhorenvio.com.br/api/v2/me/orders/${ORDER_ID}`);
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer token-de-teste');
    expect(init.body).toBeUndefined();
  });

  it('PED-41: envio inexistente (404) devolve null', async () => {
    fetchMock.mockResolvedValue(respond(404, { message: 'No query results for model [App\\Order]' }));

    expect(await findShipmentOrder(ORDER_ID)).toBeNull();
  });

  it('PED-49: outro erro lança o erro do Melhor Envio com status e caminho', async () => {
    fetchMock.mockResolvedValue(respond(500, 'erro interno'));

    await expect(findShipmentOrder(ORDER_ID)).rejects.toThrow(`Melhor Envio [500] /api/v2/me/orders/${ORDER_ID}`);
  });
});

describe('chamadas POST', () => {
  it('a compra continua sendo POST com o carrinho no corpo', async () => {
    fetchMock.mockResolvedValue(respond(200, { purchase: { status: 'paid' } }));

    await purchaseLabel(ORDER_ID);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://sandbox.melhorenvio.com.br/api/v2/me/shipment/checkout');
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ orders: [ORDER_ID] });
  });
});
