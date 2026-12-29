import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import { post } from './support/http';

const behindProxy = (forwardedFor: string) => ({ 'x-forwarded-for': forwardedFor });

async function attempts(count: number, headers: (i: number) => Record<string, string>) {
  const statuses: number[] = [];
  for (let i = 0; i < count; i += 1) statuses.push((await post('/checkout/session', {}, headers(i))).status);
  return statuses;
}

let app: Core.Strapi;

beforeAll(async () => {
  process.env.IS_PROXIED = 'true';
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
  delete process.env.IS_PROXIED;
});

describe('IP da cliente atrás do proxy reverso', () => {
  it('conta o último IP do X-Forwarded-For, o que o proxy acrescentou, e ignora o primeiro forjado', async () => {
    const statuses = await attempts(11, (i) => behindProxy(`198.51.100.${i + 1}, 203.0.113.50`));
    expect(statuses.slice(0, 10).every((status) => status !== 429)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it('conta à parte outra cliente que chega pelo mesmo proxy', async () => {
    const statuses = await attempts(10, () => behindProxy('198.51.100.1, 203.0.113.51'));
    expect(statuses.every((status) => status !== 429)).toBe(true);
  });
});
