import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import path from 'node:path';

const backendDir = path.resolve(__dirname, '../../..');
const requireFromApp = createRequire(path.join(backendDir, 'dist', 'index.js'));

export type StripeParams = Record<string, string>;

export function createStripeFake() {
  const sessions: StripeParams[] = [];
  let failing = false;
  let server: Server | null = null;
  let port = 0;
  let counter = 0;

  function patchStripeModule() {
    const resolved = requireFromApp.resolve('stripe');
    const RealStripe = requireFromApp('stripe');
    if (RealStripe.isFake) return;

    function FakeStripe(key: string, config: Record<string, unknown> = {}) {
      return new RealStripe(key, {
        ...config,
        host: '127.0.0.1',
        port,
        protocol: 'http',
        maxNetworkRetries: 0,
      });
    }
    Object.assign(FakeStripe, RealStripe, { isFake: true });
    FakeStripe.prototype = RealStripe.prototype;
    const cached = requireFromApp.cache[resolved];
    if (cached) cached.exports = FakeStripe;
  }

  function handle(method: string | undefined, url: string | undefined, raw: string) {
    if (method === 'POST' && url === '/v1/checkout/sessions') {
      if (failing) {
        return { status: 500, body: { error: { type: 'api_error', message: 'Falha simulada do Stripe.' } } };
      }
      sessions.push(Object.fromEntries(new URLSearchParams(raw)));
      counter += 1;
      return {
        status: 200,
        body: {
          id: `cs_test_fake${counter}`,
          object: 'checkout.session',
          url: `https://checkout.stripe.test/${counter}`,
          payment_intent: null,
        },
      };
    }
    return { status: 404, body: { error: { type: 'invalid_request_error', message: 'Rota nao simulada.' } } };
  }

  return {
    sessions,
    setFailing(value: boolean) {
      failing = value;
    },
    reset() {
      sessions.length = 0;
      failing = false;
    },
    async start() {
      server = createServer((req, res) => {
        let raw = '';
        req.on('data', (chunk) => {
          raw += chunk;
        });
        req.on('end', () => {
          const { status, body } = handle(req.method, req.url, raw);
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(body));
        });
      });
      await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
      port = (server.address() as AddressInfo).port;
      patchStripeModule();
    },
    async stop() {
      await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
    },
  };
}
