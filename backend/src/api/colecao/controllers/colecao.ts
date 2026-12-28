import { factories } from '@strapi/strapi';

export default factories.createCoreController(
  'api::colecao.colecao',
  ({ strapi }) => ({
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
