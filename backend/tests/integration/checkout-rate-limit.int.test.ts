import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import { testEnv } from './setup/env';
import { post } from './support/http';

const fromNext = (ip: string) => ({
  'x-storefront-secret': testEnv.STOREFRONT_PROXY_SECRET,
  'x-storefront-client-ip': ip,
});

async function attempts(count: number, headers: (i: number) => Record<string, string>) {
  const statuses: number[] = [];
  for (let i = 0; i < count; i += 1) statuses.push((await post('/checkout/session', {}, headers(i))).status);
  return statuses;
}

let app: Core.Strapi;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

describe('limite do checkout pelo IP da cliente', () => {
  it('conta cada cliente à parte quando o pedido vem do servidor do Next', async () => {
    const first = await attempts(11, () => fromNext('203.0.113.10'));
    expect(first.slice(0, 10).every((status) => status !== 429)).toBe(true);
    expect(first[10]).toBe(429);

    const other = await attempts(10, () => fromNext('203.0.113.11'));
    expect(other.every((status) => status !== 429)).toBe(true);
  });

  it('sem o segredo o IP enviado é ignorado e conta o IP de quem chamou', async () => {
    const statuses = await attempts(11, (i) => ({ 'x-storefront-client-ip': `198.51.100.${i + 1}` }));
    expect(statuses.slice(0, 10).every((status) => status !== 429)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
