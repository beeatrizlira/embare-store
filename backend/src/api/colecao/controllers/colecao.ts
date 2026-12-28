import { factories } from '@strapi/strapi';
import { MAX_PUBLISHED_COLLECTIONS } from '../services/colecao';

function parseLimit(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return MAX_PUBLISHED_COLLECTIONS;
  return Math.min(parsed, MAX_PUBLISHED_COLLECTIONS);
}

export default factories.createCoreController(
  'api::colecao.colecao',
  ({ strapi }) => ({
    async listPublished(ctx) {
      const colecoes = await strapi
        .service('api::colecao.colecao')
        .listPublished(parseLimit(ctx.query.limit));

      ctx.body = {
        data: colecoes.map((colecao) => ({
          id: colecao.id,
          title: colecao.title,
          slug: colecao.slug,
          products: colecao.products,
        })),
      };
    },

    /**
     * GET /colecoes/:slug
     */
    async findBySlug(ctx) {
      const { slug } = ctx.params;

      if (!slug) {
        ctx.throw(400, 'Slug é obrigatório');
      }

      const colecao = await strapi
        .service('api::colecao.colecao')
        .findBySlug(slug);

      if (!colecao) {
        return ctx.notFound('Coleção não encontrada');
      }

      ctx.body = {
        id: colecao.id,
        title: colecao.title,
        slug: colecao.slug,
        description: colecao.description,
        cover: colecao.cover,
        products: colecao.products,
      };
    },
  }),
);
