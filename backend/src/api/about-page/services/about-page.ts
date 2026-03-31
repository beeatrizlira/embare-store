/**
 * about-page service
 */

import { factories } from '@strapi/strapi';

interface AboutPageEntry {
  title?: string | null;
  subtitle?: string | null;
  content?: string | null;
  cover?: unknown;
}

interface MediaPayload {
  url: string;
  alternativeText: string;
}

function normalizeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function extractCoverPayload(value: unknown): MediaPayload {
  if (!value || typeof value !== 'object') {
    return { url: '', alternativeText: '' };
  }

  const source = value as Record<string, unknown>;
  const directAttributes =
    source.attributes && typeof source.attributes === 'object'
      ? (source.attributes as Record<string, unknown>)
      : undefined;
  const nestedData =
    source.data && typeof source.data === 'object'
      ? (source.data as Record<string, unknown>)
      : undefined;
  const nestedAttributes =
    nestedData?.attributes && typeof nestedData.attributes === 'object'
      ? (nestedData.attributes as Record<string, unknown>)
      : undefined;
  const attributes = directAttributes ?? nestedAttributes;

  const directUrl = normalizeText(source.url);
  const attributeUrl = normalizeText(attributes?.url);
  const directAlt = normalizeText(source.alternativeText);
  const attributeAlt = normalizeText(attributes?.alternativeText);

  return {
    url: directUrl || attributeUrl,
    alternativeText: directAlt || attributeAlt,
  };
}

function getDefaultPage() {
  return {
    title: 'Sobre nos',
    subtitle: 'Conheca nossa historia e o que inspira cada colecao.',
    content: '',
    coverImageUrl: '',
    coverImageAlt: '',
  };
}

export default factories.createCoreService(
  'api::about-page.about-page' as any,
  ({ strapi }) => ({
    async getPublicPage() {
      const rawEntry = await strapi.entityService.findMany(
        'api::about-page.about-page' as any,
        {
          fields: ['title', 'subtitle', 'content'],
          populate: {
            cover: {
              fields: ['url', 'alternativeText'],
            },
          },
          publicationState: 'live',
        } as any,
      );

      const source = (Array.isArray(rawEntry) ? rawEntry[0] : rawEntry) as
        | AboutPageEntry
        | null
        | undefined;

      if (!source) {
        return getDefaultPage();
      }

      const cover = extractCoverPayload(source.cover);

      return {
        title: normalizeText(source.title) || getDefaultPage().title,
        subtitle: normalizeText(source.subtitle) || getDefaultPage().subtitle,
        content: normalizeText(source.content),
        coverImageUrl: cover.url,
        coverImageAlt: cover.alternativeText,
      };
    },
  }),
);
