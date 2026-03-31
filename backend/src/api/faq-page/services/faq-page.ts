/**
 * faq-page service
 */

import { factories } from '@strapi/strapi';

interface FaqItemEntry {
  id?: number | null;
  question?: string | null;
  answer?: string | null;
  isActive?: boolean | null;
}

interface FaqPageEntry {
  title?: string | null;
  subtitle?: string | null;
  items?: FaqItemEntry[] | null;
}

function normalizeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function normalizeNumber(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.floor(parsed);
}

function normalizeBoolean(value: unknown, fallback = true): boolean {
  if (typeof value === 'boolean') return value;
  return fallback;
}

function getDefaultFaqPage() {
  return {
    title: 'Perguntas frequentes',
    subtitle: 'Tire suas duvidas sobre pedidos, pagamento e entrega.',
    items: [] as Array<{
      id: number;
      question: string;
      answer: string;
    }>,
  };
}

export default factories.createCoreService(
  'api::faq-page.faq-page' as any,
  ({ strapi }) => ({
    async getPublicPage() {
      const rawEntry = await strapi.entityService.findMany(
        'api::faq-page.faq-page' as any,
        {
          fields: ['title', 'subtitle'],
          populate: {
            items: true,
          },
          publicationState: 'live',
        } as any,
      );

      const source = (Array.isArray(rawEntry) ? rawEntry[0] : rawEntry) as
        | FaqPageEntry
        | null
        | undefined;

      if (!source) {
        return getDefaultFaqPage();
      }

      const rawItems = Array.isArray(source.items) ? source.items : [];
      const items = rawItems
        .map((item, index) => {
          const question = normalizeText(item.question);
          const answer = normalizeText(item.answer);
          const isActive = normalizeBoolean(item.isActive, true);
          const componentId = normalizeNumber(item.id);

          return {
            id: componentId > 0 ? componentId : index + 1,
            question,
            answer,
            isActive,
          };
        })
        .filter((item) => item.isActive && item.question && item.answer)
        .map(({ id, question, answer }) => ({
          id,
          question,
          answer,
        }));

      return {
        title: normalizeText(source.title) || 'Perguntas frequentes',
        subtitle:
          normalizeText(source.subtitle) ||
          'Tire suas duvidas sobre pedidos, pagamento e entrega.',
        items,
      };
    },
  }),
);
