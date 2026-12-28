import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./modules/accounts/infrastructure/strapi/configure-accounts', () => ({ configureAccounts: vi.fn() }));

import app from './index';

function fakeStrapi() {
  return {
    store: () => ({ get: async () => ({ doneAt: '2026-01-01T00:00:00.000Z' }), set: vi.fn() }),
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
}

const warnings = (strapi: ReturnType<typeof fakeStrapi>) => strapi.log.warn.mock.calls.map((call) => call[0]);

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('CONTA-52: aviso na inicialização', () => {
  it('sem RESEND_API_KEY registra que os e-mails de conta estão desligados', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    vi.stubEnv('EMAIL_FROM', 'Embare Pearls <conta@loja.test>');
    const strapi = fakeStrapi();

    await app.bootstrap({ strapi });

    expect(warnings(strapi)).toContain('[email] e-mails de conta desligados: falta RESEND_API_KEY');
    expect(warnings(strapi)).not.toContain('[email] e-mails de conta desligados: falta EMAIL_FROM');
  });

  it('sem EMAIL_FROM registra que os e-mails de conta estão desligados', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_chave');
    vi.stubEnv('EMAIL_FROM', '');
    const strapi = fakeStrapi();

    await app.bootstrap({ strapi });

    expect(warnings(strapi)).toContain('[email] e-mails de conta desligados: falta EMAIL_FROM');
    expect(warnings(strapi)).not.toContain('[email] e-mails de conta desligados: falta RESEND_API_KEY');
  });
});
