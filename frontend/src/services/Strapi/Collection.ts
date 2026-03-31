import { Collection } from '@/types/Strapi';

const STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';

/* =========================
 * SERVICE
 * ========================= */

export async function getColecaoBySlug(slug: string): Promise<Collection> {
  const response = await fetch(`${STRAPI_URL}/api/colecoes/${slug}`, {
    method: 'GET',
  });

  if (!response.ok) {
    throw new Error('Erro ao buscar coleção');
  }

  return response.json();
}
