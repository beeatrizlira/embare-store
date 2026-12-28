import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addToCart, findShipmentOrder, purchaseLabel } from './melhorEnvio';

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

describe('addToCart: documento do remetente', () => {
  const sender = {
    MELHOR_ENVIO_FROM_NAME: 'Loja Teste',
    MELHOR_ENVIO_FROM_PHONE: '11999999999',
    MELHOR_ENVIO_FROM_ZIPCODE: '01001000',
    MELHOR_ENVIO_FROM_ADDRESS: 'Rua da Loja',
    MELHOR_ENVIO_FROM_NUMBER: '100',
    MELHOR_ENVIO_FROM_DISTRICT: 'Centro',
    MELHOR_ENVIO_FROM_CITY: 'Sao Paulo',
    MELHOR_ENVIO_FROM_STATE: 'SP',
  };

  const createCart = () =>
    addToCart({
      orderId: 'PED-1',
      serviceId: 1,
      toAddress: {
        name: 'Cliente',
        cpf: '12345678909',
        email: 'cliente@teste.local',
        phone: '11988887777',
        zipcode: '20040002',
        street: 'Rua do Cliente',
        number: '10',
        neighborhood: 'Centro',
        city: 'Rio de Janeiro',
        state: 'RJ',
      },
      products: [{ id: 1, name: 'Brinco', width: 11, height: 2, length: 16, weight: 0.1, quantity: 1 }],
    });

  const sentFrom = () => JSON.parse(fetchMock.mock.calls[0][1].body).from;

  beforeEach(() => {
    for (const [name, value] of Object.entries(sender)) vi.stubEnv(name, value);
    fetchMock.mockResolvedValue(respond(200, { id: ORDER_ID }));
  });

  it('CNPJ vai em company_document, só com dígitos, e sem document', async () => {
    vi.stubEnv('MELHOR_ENVIO_FROM_DOCUMENT', '11.222.333/0001-81');

    expect(await createCart()).toBe(ORDER_ID);

    const from = sentFrom();
    expect(from.company_document).toBe('11222333000181');
    expect(from).not.toHaveProperty('document');
  });

  it('CPF vai em document, só com dígitos, e sem company_document', async () => {
    vi.stubEnv('MELHOR_ENVIO_FROM_DOCUMENT', '529.982.247-25');

    await createCart();

    const from = sentFrom();
    expect(from.document).toBe('52998224725');
    expect(from).not.toHaveProperty('company_document');
  });

  it('documento que não é CPF nem CNPJ falha sem chamar o Melhor Envio', async () => {
    vi.stubEnv('MELHOR_ENVIO_FROM_DOCUMENT', '1234');

    await expect(createCart()).rejects.toThrow('MELHOR_ENVIO_FROM_DOCUMENT deve ser um CPF ou CNPJ.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
