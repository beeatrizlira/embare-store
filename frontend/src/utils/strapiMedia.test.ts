import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadWithStrapiUrl(url: string) {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_STRAPI_URL', url);
  return import('./strapiMedia');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getStrapiMediaUrl', () => {
  it('mantém a URL absoluta das imagens guardadas no R2', async () => {
    const { getStrapiMediaUrl } = await loadWithStrapiUrl('https://api.loja.test');
    expect(getStrapiMediaUrl('https://imagens.loja.test/uploads/colar_abc.jpg')).toBe(
      'https://imagens.loja.test/uploads/colar_abc.jpg',
    );
  });

  it('completa com a URL do Strapi o caminho das imagens do upload local', async () => {
    const { getStrapiMediaUrl } = await loadWithStrapiUrl('https://api.loja.test');
    expect(getStrapiMediaUrl('/uploads/colar_abc.jpg')).toBe('https://api.loja.test/uploads/colar_abc.jpg');
  });

  it('devolve vazio quando não há imagem', async () => {
    const { getStrapiMediaUrl } = await loadWithStrapiUrl('https://api.loja.test');
    expect(getStrapiMediaUrl(null)).toBe('');
    expect(getStrapiMediaUrl(undefined)).toBe('');
  });
});
