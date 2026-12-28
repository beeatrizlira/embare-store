import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Collection } from '@/types/Strapi';
import ProductCollectionGrid from '.';

vi.mock('embla-carousel-react', () => ({
  default: () => [() => undefined, undefined],
}));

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
  products: [product('a', 'Anel Sol'), product('b', 'Brinco Mar'), product('c', 'Colar Areia')],
};

describe('ProductCollectionGrid', () => {
  it('mostra cada produto da coleção exatamente uma vez', () => {
    render(<ProductCollectionGrid collection={collection} />);

    const names = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(names).toEqual(['Anel Sol', 'Brinco Mar', 'Colar Areia']);
  });

  it('leva à página da coleção por um link que nomeia a coleção', () => {
    render(<ProductCollectionGrid collection={collection} />);

    const link = screen.getByRole('link', { name: 'Ver Coleção Verão' });
    expect(link).toHaveAttribute('href', '/colecoes/verao');
  });
});
