import { describe, expect, it } from 'vitest';
import { emailConfigWarnings, readEmailConfig } from './container';

const FULL = {
  RESEND_API_KEY: 're_chave',
  EMAIL_FROM: 'Embare Pearls <pedidos@loja.test>',
  STORE_NOTIFICATION_EMAIL: 'dona@loja.test',
  STORE_PUBLIC_URL: 'https://loja.test/',
  STRAPI_PUBLIC_URL: 'https://api.loja.test/',
};

describe('MAIL-18 e MAIL-19: avisos de configuração na inicialização', () => {
  it('configuração completa não gera aviso', () => {
    expect(emailConfigWarnings(FULL)).toEqual([]);
  });

  it('sem a chave do Resend avisa que o envio está desligado', () => {
    expect(emailConfigWarnings({ ...FULL, RESEND_API_KEY: '' })).toEqual(['[email] envio desligado: falta RESEND_API_KEY']);
  });

  it('sem o remetente avisa que o envio está desligado', () => {
    expect(emailConfigWarnings({ ...FULL, EMAIL_FROM: '  ' })).toEqual(['[email] envio desligado: falta EMAIL_FROM']);
  });

  it('sem chave e sem remetente avisa as duas', () => {
    expect(emailConfigWarnings({})).toEqual([
      '[email] envio desligado: falta RESEND_API_KEY',
      '[email] envio desligado: falta EMAIL_FROM',
    ]);
  });

  it('sem só o e-mail da loja avisa que o aviso da loja está desligado', () => {
    expect(emailConfigWarnings({ ...FULL, STORE_NOTIFICATION_EMAIL: undefined })).toEqual([
      '[email] aviso da loja desligado: falta STORE_NOTIFICATION_EMAIL',
    ]);
  });
});

describe('readEmailConfig', () => {
  it('MAIL-18: sem chave ou sem remetente, o envio fica desligado', () => {
    expect(readEmailConfig({ ...FULL, RESEND_API_KEY: '' })).toBeNull();
    expect(readEmailConfig({ ...FULL, EMAIL_FROM: '' })).toBeNull();
  });

  it('lê remetente, e-mail da loja e URLs sem a barra final', () => {
    expect(readEmailConfig(FULL)).toEqual({
      apiKey: 're_chave',
      config: {
        from: 'Embare Pearls <pedidos@loja.test>',
        storeEmail: 'dona@loja.test',
        storePublicUrl: 'https://loja.test',
        strapiPublicUrl: 'https://api.loja.test',
      },
    });
  });

  it('MAIL-11 e MAIL-12: usa PUBLIC_URL na falta de STRAPI_PUBLIC_URL e fica sem URL quando nenhuma existe', () => {
    expect(readEmailConfig({ ...FULL, STRAPI_PUBLIC_URL: undefined, PUBLIC_URL: 'https://p.loja.test' })?.config.strapiPublicUrl).toBe(
      'https://p.loja.test',
    );
    expect(readEmailConfig({ ...FULL, STRAPI_PUBLIC_URL: undefined })?.config.strapiPublicUrl).toBeNull();
  });

  it('MAIL-19: sem e-mail da loja, storeEmail fica nulo', () => {
    expect(readEmailConfig({ ...FULL, STORE_NOTIFICATION_EMAIL: '' })?.config.storeEmail).toBeNull();
  });
});
