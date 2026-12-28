import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Collection } from '@/types/Strapi';
import { getColecaoBySlug } from '@/services/Strapi/Collection';
import CollectionPage from './page';

const NOT_FOUND = new Error('NEXT_NOT_FOUND');

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw NOT_FOUND;
  },
}));
vi.mock('@/services/Strapi/Collection', () => ({ getColecaoBySlug: vi.fn() }));
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));
vi.mock('@/components/ProductCard', () => ({
  default: ({ name }: { name: string }) => <h3>{name}</h3>,
}));

const getColecaoBySlugMock = vi.mocked(getColecaoBySlug);

function product(documentId: string, name: string) {
  return {
    documentId,
    name,
    price: 100,
    salePrice: null,
    stock: 1,
    description: '',
    images: [],
    categoria: { data: null },
    subcategoria: { data: null },
    produto_variantes: { data: [] },
  };
}

const collection: Collection = {
  id: 1,
  title: 'Verão',
  slug: 'verao',
  products: [product('a', 'Anel Sol'), product('b', 'Brinco Mar')],
};

function renderPage(slug: string) {
  return CollectionPage({ params: Promise.resolve({ slug }) });
}

beforeEach(() => {
  getColecaoBySlugMock.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('página da coleção', () => {
  it('mostra o título e todos os produtos da coleção', async () => {
    getColecaoBySlugMock.mockResolvedValue(collection);

    render(await renderPage('verao'));

    expect(getColecaoBySlugMock).toHaveBeenCalledWith('verao');
    expect(screen.getByRole('heading', { level: 1, name: 'Verão' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Anel Sol',
      'Brinco Mar',
    ]);
  });

  it('responde 404 para coleção inexistente ou não publicada', async () => {
    getColecaoBySlugMock.mockResolvedValue(null);

    await expect(renderPage('rascunho')).rejects.toBe(NOT_FOUND);
  });

  it('mostra aviso de indisponibilidade e registra o erro quando o Strapi falha', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    getColecaoBySlugMock.mockRejectedValue(new TypeError('fetch failed'));

    render(await renderPage('verao'));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Coleção indisponível');
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError.mock.calls[0]).toEqual([expect.stringContaining('fetch failed')]);
  });
});
