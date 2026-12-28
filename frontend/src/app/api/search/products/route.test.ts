import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { getProducts } from '@/services/Strapi/Product';
import { GET } from './route';

vi.mock('@/services/Strapi/Product', () => ({ getProducts: vi.fn() }));

function strapiProduct(documentId: string, price: number, salePrice: number | null) {
  return { documentId, slug: documentId, name: documentId, price, salePrice, images: [] };
}

describe('GET /api/search/products', () => {
  it('devolve como preço de cada sugestão o valor que o checkout cobra', async () => {
    vi.mocked(getProducts).mockResolvedValue({
      data: [strapiProduct('promo', 100, 80), strapiProduct('cheio', 100, null), strapiProduct('alta', 100, 120)],
      meta: { pagination: { page: 1, pageSize: 6, pageCount: 1, total: 3 } },
    } as unknown as Awaited<ReturnType<typeof getProducts>>);

    const response = await GET(new NextRequest('http://loja.test/api/search/products?q=anel'));
    const body = await response.json();

    expect(body.data.map((item: { slug: string; price: number }) => [item.slug, item.price])).toEqual([
      ['promo', 80],
      ['cheio', 100],
      ['alta', 120],
    ]);
  });
});
