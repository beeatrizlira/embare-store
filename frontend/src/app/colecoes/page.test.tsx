import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Collection } from '@/types/Strapi';
import { getPublishedCollections } from '@/services/Strapi/Collection';
import CollectionsPage, { metadata } from './page';

vi.mock('@/services/Strapi/Collection', () => ({ getPublishedCollections: vi.fn() }));
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/Footer', () => ({ default: () => null }));

const getPublishedCollectionsMock = vi.mocked(getPublishedCollections);

const collection = (slug: string, title: string, products: number): Collection => ({
  id: slug.length,
  title,
  slug,
  products: Array.from({ length: products }, () => ({}) as Collection['products'][number]),
});

beforeEach(() => {
  getPublishedCollectionsMock.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('página de coleções', () => {
  it('lista cada coleção publicada com o total de produtos e o link para a página dela', async () => {
    getPublishedCollectionsMock.mockResolvedValue([collection('verao', 'Verão', 3), collection('perolas', 'Pérolas', 1)]);

    render(await CollectionsPage());

    expect(screen.getByRole('heading', { level: 1, name: 'Coleções' })).toBeInTheDocument();
    const verao = screen.getByRole('link', { name: /Verão/ });
    expect(verao).toHaveAttribute('href', '/colecoes/verao');
    expect(within(verao).getByText('3 produtos')).toBeInTheDocument();
    const perolas = screen.getByRole('link', { name: /Pérolas/ });
    expect(perolas).toHaveAttribute('href', '/colecoes/perolas');
    expect(within(perolas).getByText('1 produto')).toBeInTheDocument();
  });

  it('sem coleções publicadas mostra o aviso e o link para todos os produtos', async () => {
    getPublishedCollectionsMock.mockResolvedValue([]);

    render(await CollectionsPage());

    expect(screen.getByText('Nenhuma coleção disponível no momento.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver todos os produtos' })).toHaveAttribute('href', '/busca');
  });

  it('com o Strapi fora do ar mostra que as coleções estão indisponíveis', async () => {
    getPublishedCollectionsMock.mockRejectedValue(new Error('fora do ar'));

    render(await CollectionsPage());

    expect(screen.getByText('Não foi possível carregar as coleções agora. Tente novamente em alguns instantes.')).toBeInTheDocument();
  });

  it('tem o título da aba', () => {
    expect(metadata.title).toBe('Coleções — Embare Pearls');
  });
});
