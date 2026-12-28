import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Collection } from '@/types/Strapi';
import { getPublishedCollections } from '@/services/Strapi/Collection';
import Home from './page';

vi.mock('@/services/Strapi/Collection', () => ({ getPublishedCollections: vi.fn() }));
vi.mock('@/components/Header', () => ({ default: () => null }));
const heroItems = vi.hoisted(() => ({ current: [] as Array<{ link: string; desktopImage: { alt: string }; mobileImage: { alt: string } }> }));
vi.mock('@/components/Hero', () => ({
  default: ({ items }: { items: typeof heroItems.current }) => {
    heroItems.current = items;
    return null;
  },
}));
vi.mock('@/components/CategoriesGrid', () => ({ default: () => null }));
vi.mock('@/components/InstagramTagbox', () => ({ default: () => null }));
vi.mock('@/components/Benefits', () => ({ default: () => <p>benefícios</p> }));
vi.mock('@/components/Footer', () => ({ default: () => null }));
vi.mock('@/components/ProductCollectionGrid', () => ({
  default: ({ collection }: { collection: Collection }) => <h2>{collection.title}</h2>,
}));

const getPublishedCollectionsMock = vi.mocked(getPublishedCollections);

function collection(slug: string, title: string): Collection {
  return { id: slug.length, slug, title, products: [] };
}

async function renderHome() {
  render(await Home());
}

beforeEach(() => {
  getPublishedCollectionsMock.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Home', () => {
  it('banners levam às categorias do que mostram, com texto alternativo descritivo', async () => {
    getPublishedCollectionsMock.mockResolvedValue([]);

    await renderHome();

    expect(heroItems.current.map((item) => item.link)).toEqual(['/categorias/brincos', '/categorias/pulseiras']);
    expect(heroItems.current[0].desktopImage.alt).toBe(
      'Coleção Exclusive Pearls: brincos de argola em ouro e prata. Comprar agora.',
    );
    expect(heroItems.current[1].desktopImage.alt).toBe(
      'Elegância em cada detalhe: pulseira dourada no braço de uma modelo. Descubra a coleção.',
    );
    for (const item of heroItems.current) expect(item.mobileImage.alt).toBe(item.desktopImage.alt);
  });

  it('pede até 2 coleções publicadas e mostra cada uma uma vez, na ordem recebida', async () => {
    getPublishedCollectionsMock.mockResolvedValue([
      collection('nova', 'Nova'),
      collection('antiga', 'Antiga'),
    ]);

    await renderHome();

    expect(getPublishedCollectionsMock).toHaveBeenCalledWith(2);
    const titles = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(titles).toEqual(['Nova', 'Antiga']);
  });

  it('mostra uma coleção só uma vez quando há apenas uma publicada', async () => {
    getPublishedCollectionsMock.mockResolvedValue([collection('unica', 'Única')]);

    await renderHome();

    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Única',
    ]);
  });

  it('não mostra a seção de coleções quando não há coleção publicada', async () => {
    getPublishedCollectionsMock.mockResolvedValue([]);

    await renderHome();

    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
    expect(screen.getByText('benefícios')).toBeInTheDocument();
  });

  it('renderiza sem a seção de coleções e registra o erro sem o objeto original quando o Strapi falha', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failure = new TypeError('fetch failed', {
      cause: { code: 'ECONNREFUSED', request: { body: 'cliente@teste.local' } },
    });
    getPublishedCollectionsMock.mockRejectedValue(failure);

    await renderHome();

    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
    expect(screen.getByText('benefícios')).toBeInTheDocument();
    expect(consoleError).toHaveBeenCalledTimes(1);
    const logged = consoleError.mock.calls[0];
    expect(logged).toHaveLength(1);
    expect(logged[0]).toEqual(expect.stringContaining('fetch failed'));
    expect(logged[0]).not.toContain('cliente@teste.local');
  });
});
