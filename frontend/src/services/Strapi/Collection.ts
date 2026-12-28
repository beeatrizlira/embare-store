import { Collection } from '@/types/Strapi';

const STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';

export async function getPublishedCollections(
  limit: number,
): Promise<Collection[]> {
  const response = await fetch(`${STRAPI_URL}/api/colecoes?limit=${limit}`, {
    method: 'GET',
    next: { revalidate: 60 },
  });

  if (!response.ok) {
    throw new Error(`Erro ao buscar coleções publicadas (HTTP ${response.status})`);
  }

  const payload = (await response.json()) as { data?: Collection[] };
  return Array.isArray(payload.data) ? payload.data : [];
}

export async function getColecaoBySlug(slug: string): Promise<Collection> {
  const response = await fetch(`${STRAPI_URL}/api/colecoes/${slug}`, {
    method: 'GET',
  });

  if (!response.ok) {
    throw new Error('Erro ao buscar coleção');
  }

  return response.json();
}
