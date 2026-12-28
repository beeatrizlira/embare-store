import { afterEach, describe, expect, it, vi } from 'vitest';
import { getColecaoBySlug, getPublishedCollections } from './Collection';

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getPublishedCollections', () => {
  it('consulta a rota de coleções publicadas com o limite e devolve a lista', async () => {
    const collections = [{ id: 1, title: 'Nova', slug: 'nova', products: [] }];
    const fetchMock = mockFetch(200, { data: collections });

    await expect(getPublishedCollections(2)).resolves.toEqual(collections);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/colecoes\?limit=2$/);
  });
});

describe('getColecaoBySlug', () => {
  it('devolve a coleção encontrada', async () => {
    const collection = { id: 1, title: 'Verão', slug: 'verao', products: [] };
    const fetchMock = mockFetch(200, collection);

    await expect(getColecaoBySlug('verao')).resolves.toEqual(collection);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/colecoes\/verao$/);
  });

  it('devolve null quando a coleção não existe ou não está publicada', async () => {
    mockFetch(404, { data: null, error: { status: 404 } });

    await expect(getColecaoBySlug('rascunho')).resolves.toBeNull();
  });

  it('lança erro quando o Strapi responde com falha', async () => {
    mockFetch(500, { data: null });

    await expect(getColecaoBySlug('verao')).rejects.toThrow();
  });
});
