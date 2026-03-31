export default ({ strapi }: { strapi: any }) => ({
  /**
   * Retorna uma coleção por slug com produtos populados
   */
  async findBySlug(slug: string) {
    const colecoes = await strapi.entityService.findMany(
      'api::colecao.colecao',
      {
        filters: { slug },
        populate: {
          cover: true,
          products: {
            populate: [
              'images',
              'categoria',
              'subcategoria',
              'produto_variantes',
            ],
          },
        },
      },
    );

    if (!colecoes || !colecoes.length) {
      throw new Error('Coleção não encontrada');
    }

    return colecoes[0];
  },
});
