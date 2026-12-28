export interface StrapiServerOptions {
  method?: 'GET' | 'POST' | 'PUT';
  body?: unknown;
  token?: string | null;
  clientIp?: string | null;
}

export interface StrapiServerResult {
  status: number;
  data: unknown;
  error?: 'unavailable';
}

export async function strapiServerFetch(
  path: string,
  { method = 'GET', body, token, clientIp }: StrapiServerOptions = {},
): Promise<StrapiServerResult> {
  const baseUrl = process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const proxySecret = process.env.STOREFRONT_PROXY_SECRET;
  if (proxySecret && clientIp) {
    headers['x-storefront-secret'] = proxySecret;
    headers['x-storefront-client-ip'] = clientIp;
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    return { status: 503, data: null, error: 'unavailable' };
  }

  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}
