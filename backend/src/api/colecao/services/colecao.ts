export const MAX_PUBLISHED_COLLECTIONS = 10;

export default ({ strapi }: { strapi: any }) => ({
  async findBySlug(slug: string) {
    return strapi.documents('api::colecao.colecao').findFirst({
      filters: { slug },
      status: 'published',
      populate: {
        cover: true,
        products: {
          populate: ['images', 'categoria', 'subcategoria', 'produto_variantes'],
        },
      },
    });
  },

  async listPublished(limit: number) {
    return strapi.documents('api::colecao.colecao').findMany({
      status: 'published',
      sort: { publishedAt: 'desc' },
      limit,
      fields: ['title', 'slug'],
      populate: {
        products: {
          fields: ['name', 'slug', 'price', 'salePrice'],
          populate: { images: { fields: ['url', 'alternativeText', 'width', 'height'] } },
        },
      },
    });
  },
});
