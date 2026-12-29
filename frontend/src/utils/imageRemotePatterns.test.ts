import { describe, expect, it } from 'vitest';
import { imageRemotePatterns } from './imageRemotePatterns';

const localStrapi = { protocol: 'http', hostname: 'localhost', port: '1337', pathname: '/uploads/**' };

describe('imageRemotePatterns', () => {
  it('sem variáveis libera só o Strapi local do desenvolvimento', () => {
    expect(imageRemotePatterns({})).toEqual([localStrapi]);
  });

  it('libera as imagens do Strapi publicado e do domínio público do R2', () => {
    expect(
      imageRemotePatterns({
        NEXT_PUBLIC_STRAPI_URL: 'https://api.loja.test',
        NEXT_PUBLIC_MEDIA_URL: 'https://imagens.loja.test/',
      }),
    ).toEqual([
      localStrapi,
      { protocol: 'https', hostname: 'api.loja.test', port: '', pathname: '/uploads/**' },
      { protocol: 'https', hostname: 'imagens.loja.test', port: '', pathname: '/uploads/**' },
    ]);
  });

  it('mantém a porta de uma URL que tenha porta', () => {
    expect(imageRemotePatterns({ NEXT_PUBLIC_STRAPI_URL: 'http://127.0.0.1:13370' })).toEqual([
      localStrapi,
      { protocol: 'http', hostname: '127.0.0.1', port: '13370', pathname: '/uploads/**' },
    ]);
  });
});
