import { describe, expect, it } from 'vitest';
import { mediaSources, r2UploadConfig } from './r2-upload';

const r2Env = {
  R2_ACCOUNT_ID: 'conta123',
  R2_ACCESS_KEY_ID: 'chave-id',
  R2_SECRET_ACCESS_KEY: 'chave-secreta',
  R2_BUCKET: 'embare-imagens',
  R2_PUBLIC_URL: 'https://imagens.loja.test/',
};

describe('r2UploadConfig', () => {
  it('sem nenhuma variável do R2 mantém o upload local', () => {
    expect(r2UploadConfig({})).toBeNull();
    expect(r2UploadConfig({ R2_BUCKET: '  ' })).toBeNull();
  });

  it('com todas as variáveis aponta o provedor aws-s3 para o R2', () => {
    expect(r2UploadConfig(r2Env)).toEqual({
      provider: 'aws-s3',
      providerOptions: {
        baseUrl: 'https://imagens.loja.test',
        rootPath: 'uploads',
        s3Options: {
          endpoint: 'https://conta123.r2.cloudflarestorage.com',
          region: 'auto',
          credentials: { accessKeyId: 'chave-id', secretAccessKey: 'chave-secreta' },
          params: { Bucket: 'embare-imagens' },
        },
      },
    });
  });

  it('com parte das variáveis falha dizendo quais faltam', () => {
    expect(() => r2UploadConfig({ ...r2Env, R2_SECRET_ACCESS_KEY: '', R2_PUBLIC_URL: undefined })).toThrow(
      'Configuração do R2 incompleta: falta R2_SECRET_ACCESS_KEY, R2_PUBLIC_URL',
    );
  });
});

describe('mediaSources', () => {
  const defaults = ["'self'", 'data:', 'blob:', 'https://market-assets.strapi.io'];

  it('sem R2 libera só as origens padrão do admin', () => {
    expect(mediaSources({})).toEqual(defaults);
  });

  it('com R2 libera também a origem pública das imagens', () => {
    expect(mediaSources({ R2_PUBLIC_URL: 'https://imagens.loja.test/uploads' })).toEqual([
      ...defaults,
      'https://imagens.loja.test',
    ]);
  });
});
