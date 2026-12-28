import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Core } from '@strapi/strapi';
import { startStrapi, stopStrapi } from './setup/strapi';
import { createProduct } from './support/fixtures';
import { get } from './support/http';

const COLLECTION_UID = 'api::colecao.colecao';
const PRODUCT_UID = 'api::produto.produto';

let app: Core.Strapi;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
});

async function createDraftProduct(name: string) {
  return app.documents(PRODUCT_UID as any).create({
    data: {
      name,
      slug: name.toLowerCase().replace(/\s+/g, '-'),
      price: 80,
      weight: 0.1,
      length: 10,
      width: 10,
      height: 2,
    } as any,
  });
}

async function createCollection(
  data: { title: string; slug: string; products: string[] },
  status?: 'published',
) {
  return app.documents(COLLECTION_UID as any).create({
    data: { title: data.title, slug: data.slug, products: data.products } as any,
    ...(status ? { status } : {}),
  });
}

describe('GET /colecoes', () => {
  it('devolve lista vazia quando não há coleção publicada', async () => {
    const published = await createProduct(app, { price: 100, stock: 1, name: 'Pulseira Solta' });
    await createCollection({ title: 'Rascunho', slug: 'rascunho', products: [published.documentId] });

    const response = await get('/colecoes');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  it('devolve as coleções publicadas mais recentes primeiro, até o limite, só com produtos publicados', async () => {
    const published = await createProduct(app, { price: 100, stock: 1, name: 'Colar Publicado' });
    const draft = await createDraftProduct('Colar Rascunho');
    await createCollection({ title: 'Antiga', slug: 'antiga', products: [published.documentId] }, 'published');
    await createCollection({ title: 'Meio', slug: 'meio', products: [published.documentId] }, 'published');
    await createCollection(
      { title: 'Nova', slug: 'nova', products: [published.documentId, draft.documentId] },
      'published',
    );

    const response = await get('/colecoes?limit=2');

    expect(response.status).toBe(200);
    expect(response.body.data.map((collection: any) => collection.slug)).toEqual(['nova', 'meio']);
    const [nova] = response.body.data;
    expect(Object.keys(nova).sort()).toEqual(['id', 'products', 'slug', 'title']);
    expect(nova.products).toHaveLength(1);
    expect(nova.products[0]).toMatchObject({
      name: 'Colar Publicado',
      price: 100,
      documentId: published.documentId,
    });
    expect(nova.products[0]).not.toHaveProperty('stock');
  });
});

describe('GET /colecoes/:slug', () => {
  it('devolve só a coleção publicada e só os produtos publicados dela', async () => {
    const published = await createProduct(app, { price: 100, stock: 1, name: 'Anel Publicado' });
    const draft = await createDraftProduct('Anel Rascunho');
    await createCollection(
      { title: 'Verão', slug: 'verao', products: [published.documentId, draft.documentId] },
      'published',
    );

    const response = await get('/colecoes/verao');

    expect(response.status).toBe(200);
    expect(response.body.title).toBe('Verão');
    expect(response.body.products.map((product: any) => product.name)).toEqual(['Anel Publicado']);
  });

  it('responde 404 para coleção que só existe em rascunho', async () => {
    const published = await createProduct(app, { price: 100, stock: 1, name: 'Brinco Publicado' });
    await createCollection({ title: 'Inverno', slug: 'inverno', products: [published.documentId] });

    const response = await get('/colecoes/inverno');

    expect(response.status).toBe(404);
  });

  it('responde 404 para slug inexistente', async () => {
    const response = await get('/colecoes/nao-existe');

    expect(response.status).toBe(404);
  });
});
