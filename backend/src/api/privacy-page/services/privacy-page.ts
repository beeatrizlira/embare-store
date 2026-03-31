/**
 * privacy-page service
 */

import { factories } from '@strapi/strapi';

interface PrivacyPageEntry {
  title?: string | null;
  subtitle?: string | null;
  content?: string | null;
}

function normalizeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function getDefaultPage() {
  return {
    title: 'Politica de Privacidade',
    subtitle:
      'Saiba como coletamos, usamos e protegemos os seus dados pessoais.',
    content: '',
  };
}

export default factories.createCoreService(
  'api::privacy-page.privacy-page' as any,
  ({ strapi }) => ({
    async getPublicPage() {
      const rawEntry = await strapi.entityService.findMany(
        'api::privacy-page.privacy-page' as any,
        {
          fields: ['title', 'subtitle', 'content'],
          publicationState: 'live',
        } as any,
      );

      const source = (Array.isArray(rawEntry) ? rawEntry[0] : rawEntry) as
        | PrivacyPageEntry
        | null
        | undefined;

      if (!source) {
        return getDefaultPage();
      }

      return {
        title: normalizeText(source.title) || getDefaultPage().title,
        subtitle: normalizeText(source.subtitle) || getDefaultPage().subtitle,
        content: normalizeText(source.content),
      };
    },
  }),
);
