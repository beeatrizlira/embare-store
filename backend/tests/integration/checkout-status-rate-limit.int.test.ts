import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import { get } from './support/http';

let app: Core.Strapi;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

describe('PAY-28: limite de consultas de status por IP', () => {
  it('responde 429 na 61a requisicao do minuto, mesmo variando a sessao', async () => {
    const statuses: number[] = [];
    for (let i = 1; i <= 61; i += 1) {
      statuses.push((await get(`/checkout/status/cs_test_limite${i}`)).status);
    }

    expect(statuses.slice(0, 60).every((status) => status === 404)).toBe(true);
    expect(statuses[60]).toBe(429);
  });
});
