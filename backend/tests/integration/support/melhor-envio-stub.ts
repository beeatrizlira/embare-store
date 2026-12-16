const ME_HOST = 'melhorenvio.com.br';

export interface MelhorEnvioCall {
  path: string;
  body: unknown;
}

export interface ShippingQuoteStub {
  id: number;
  name: string;
  carrier: string;
  price: string;
  deadline: number;
}

export const DEFAULT_QUOTE: ShippingQuoteStub = {
  id: 1,
  name: 'PAC',
  carrier: 'Correios',
  price: '15.00',
  deadline: 5,
};

export function installMelhorEnvioStub() {
  const realFetch = globalThis.fetch;
  const calls: MelhorEnvioCall[] = [];
  let quotes: ShippingQuoteStub[] = [DEFAULT_QUOTE];
  let failing = false;

  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (!url.hostname.endsWith(ME_HOST)) return realFetch(input, init);

    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ path: url.pathname, body });

    if (failing) return respond({ message: 'indisponivel' }, 503);

    switch (url.pathname) {
      case '/api/v2/me/shipment/calculate':
        return respond(
          quotes.map((quote) => ({
            id: quote.id,
            name: quote.name,
            company: { name: quote.carrier },
            price: quote.price,
            delivery_time: quote.deadline,
          })),
        );
      case '/api/v2/me/cart':
        return respond({ id: 'cart-test-uuid' });
      case '/api/v2/me/shipment/checkout':
        return respond({ purchase: { status: 'paid' } });
      case '/api/v2/me/shipment/generate':
        return respond({ 'cart-test-uuid': { status: true, message: 'ok' } });
      case '/api/v2/me/shipment/print':
        return respond({ url: 'https://melhorenvio.test/etiqueta.pdf' });
      default:
        return respond({ message: 'rota nao simulada' }, 404);
    }
  };

  return {
    calls,
    setQuotes(next: ShippingQuoteStub[]) {
      quotes = next;
    },
    setFailing(value: boolean) {
      failing = value;
    },
    reset() {
      calls.length = 0;
      quotes = [DEFAULT_QUOTE];
      failing = false;
    },
  };
}
