/**
 * terms-page service
 */

import { factories } from '@strapi/strapi';

interface TermsPageEntry {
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
    title: 'Termos e Condicoes',
    subtitle: 'Regras para uso do site e realizacao de compras.',
    content: '',
  };
}

export default factories.createCoreService(
  'api::terms-page.terms-page' as any,
  ({ strapi }) => ({
    async getPublicPage() {
      const rawEntry = await strapi.entityService.findMany(
        'api::terms-page.terms-page' as any,
        {
          fields: ['title', 'subtitle', 'content'],
          publicationState: 'live',
        } as any,
      );

      const source = (Array.isArray(rawEntry) ? rawEntry[0] : rawEntry) as
        | TermsPageEntry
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
