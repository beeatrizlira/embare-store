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
});
