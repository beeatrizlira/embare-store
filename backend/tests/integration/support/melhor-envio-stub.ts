const ME_HOST = 'melhorenvio.com.br';
const ORDERS_PREFIX = '/api/v2/me/orders/';

export const PURCHASE_PATH = '/api/v2/me/shipment/checkout';
export const LABEL_URL = 'https://melhorenvio.test/etiqueta.pdf';

export interface MelhorEnvioCall {
  method: string;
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

export interface CartStub {
  paid: boolean;
  generated: boolean;
  canceled: boolean;
  expired: boolean;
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
  const carts = new Map<string, CartStub>();
  const failures = new Map<string, { status: number; body: unknown }>();
  let quotes: ShippingQuoteStub[] = [DEFAULT_QUOTE];
  let failing = false;
  let cartCounter = 0;

  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

  const ordersOf = (body: unknown): string[] =>
    Array.isArray((body as { orders?: unknown })?.orders) ? (body as { orders: string[] }).orders : [];

  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (!url.hostname.endsWith(ME_HOST)) return realFetch(input, init);

    const method = (init?.method ?? 'GET').toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ method, path: url.pathname, body });

    if (failing) return respond({ message: 'indisponivel' }, 503);
    const failure = failures.get(url.pathname.startsWith(ORDERS_PREFIX) ? ORDERS_PREFIX : url.pathname);
    if (failure) return respond(failure.body, failure.status);

    if (method === 'GET' && url.pathname.startsWith(ORDERS_PREFIX)) {
      const id = decodeURIComponent(url.pathname.slice(ORDERS_PREFIX.length));
      const cart = carts.get(id);
      if (!cart) return respond({ message: 'No query results for model [App\\Order]' }, 404);
      const at = (flag: boolean) => (flag ? '2026-12-28 10:00:00' : null);
      return respond({
        id,
        status: cart.canceled
          ? 'canceled'
          : cart.expired
            ? 'expired'
            : cart.generated
              ? 'generated'
              : cart.paid
                ? 'released'
                : 'pending',
        paid_at: at(cart.paid),
        generated_at: at(cart.generated),
        canceled_at: at(cart.canceled),
        expired_at: at(cart.expired),
      });
    }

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
      case '/api/v2/me/cart': {
        cartCounter += 1;
        const id = `cart-test-uuid-${cartCounter}`;
        carts.set(id, { paid: false, generated: false, canceled: false, expired: false });
        return respond({ id });
      }
      case PURCHASE_PATH:
        for (const id of ordersOf(body)) {
          const cart = carts.get(id);
          if (cart) cart.paid = true;
        }
        return respond({ purchase: { status: 'paid' } });
      case '/api/v2/me/shipment/generate':
        return respond(
          Object.fromEntries(
            ordersOf(body).map((id) => {
              const cart = carts.get(id);
              if (cart?.paid) cart.generated = true;
              return [id, { status: Boolean(cart?.paid), message: cart?.paid ? 'ok' : 'envio não pago' }];
            }),
          ),
        );
      case '/api/v2/me/shipment/print':
        return respond({ url: LABEL_URL });
      default:
        return respond({ message: 'rota nao simulada' }, 404);
    }
  };

  return {
    calls,
    carts,
    setQuotes(next: ShippingQuoteStub[]) {
      quotes = next;
    },
    setFailing(value: boolean) {
      failing = value;
    },
    failOn(path: string, status = 503, body: unknown = { message: 'indisponivel' }) {
      failures.set(path, { status, body });
    },
    clearFailures() {
      failures.clear();
    },
    seedCart(id: string, state: Partial<CartStub> = {}) {
      carts.set(id, { paid: false, generated: false, canceled: false, expired: false, ...state });
    },
    purchases() {
      return calls.filter((call) => call.path === PURCHASE_PATH).length;
    },
    reset() {
      calls.length = 0;
      carts.clear();
      failures.clear();
      quotes = [DEFAULT_QUOTE];
      failing = false;
      cartCounter = 0;
    },
  };
}
