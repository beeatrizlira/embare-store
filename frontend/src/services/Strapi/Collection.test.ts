import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPublishedCollections } from './Collection';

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
