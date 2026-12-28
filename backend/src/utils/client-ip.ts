import { timingSafeEqual } from 'node:crypto';

export const CLIENT_IP_HEADER = 'x-storefront-client-ip';
export const PROXY_SECRET_HEADER = 'x-storefront-secret';

const IP_PATTERN = /^[0-9a-fA-F:.]{2,45}$/;

type Headers = Record<string, string | string[] | undefined>;

const single = (value: string | string[] | undefined) => (typeof value === 'string' ? value : undefined);

function sameSecret(received: string | undefined, secret: string): boolean {
  if (received === undefined) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function clientIp(headers: Headers, fallback: string, secret: string | undefined): string {
  if (!secret || !sameSecret(single(headers[PROXY_SECRET_HEADER]), secret)) return fallback;
  const ip = single(headers[CLIENT_IP_HEADER])?.trim();
  return ip && IP_PATTERN.test(ip) ? ip : fallback;
}
