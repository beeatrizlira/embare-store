const baseUrl = () => `http://127.0.0.1:${process.env.PORT}/api`;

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

export interface AsaasNoticeTarget {
  checkoutId: string | null;
  orderId: number | null;
}

function asaasNoticeBody(event: string, target: AsaasNoticeTarget) {
  const externalReference = target.orderId === null ? null : String(target.orderId);
  const base = { id: `evt_${Math.random().toString(36).slice(2)}`, event, dateCreated: '2026-12-22 10:00:00' };
  if (event.startsWith('PAYMENT_')) {
    return { ...base, payment: { id: 'pay_1', checkoutSession: target.checkoutId, externalReference } };
  }
  return { ...base, checkout: { id: target.checkoutId, externalReference } };
}

export async function sendAsaasNotice(
  event: string,
  target: AsaasNoticeTarget,
  token: string | null = String(process.env.ASAAS_WEBHOOK_TOKEN),
): Promise<HttpResult> {
  return post('/asaas/webhook', asaasNoticeBody(event, target), token === null ? {} : { 'asaas-access-token': token });
}
