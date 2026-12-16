import type { Core } from '@strapi/strapi';

export default ({ strapi }: { strapi: Core.Strapi }) => ({
  async calculate(ctx: any) {
    const body = ctx.request.body ?? {};

    try {
      ctx.body = await strapi.service('api::shipping.shipping').calculate({
        zipcode: body.zipcode,
        orderItems: body.orderItems,
      });
    } catch (error: any) {
      if (error?.name === 'ApplicationError') {
        return ctx.badRequest(error.message);
      }

      strapi.log.error('[shipping/calculate] falha ao calcular frete', error);
      return ctx.internalServerError('Nao foi possivel calcular o frete agora.');
    }
  },
});
