import Stripe from 'stripe';

const baseUrl = () => `http://127.0.0.1:${process.env.PORT}/api`;
const stripe = new Stripe('sk_test_dummy');

export interface HttpResult {
  status: number;
  body: any;
}

async function toResult(response: Response): Promise<HttpResult> {
  return { status: response.status, body: await response.json().catch(() => null) };
}

export async function get(path: string): Promise<HttpResult> {
  return toResult(await fetch(`${baseUrl()}${path}`));
}

export async function post(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<HttpResult> {
  const response = await fetch(`${baseUrl()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return toResult(response);
}

export async function sendStripeEvent(type: string, object: Record<string, unknown>): Promise<HttpResult> {
  const payload = JSON.stringify({
    id: `evt_${Math.random().toString(36).slice(2)}`,
    type,
    data: { object },
  });
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: String(process.env.STRIPE_WEBHOOK_SECRET),
  });
  return post('/stripe/webhook', payload, { 'stripe-signature': signature });
}
