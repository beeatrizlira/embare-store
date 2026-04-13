export default ({ strapi }: { strapi: any }) => ({
  async calculate(ctx: any) {
    const body = ctx.request.body ?? {};

    try {
      const service = strapi.service('api::shipping.shipping') as any;
      ctx.body = await service.calculate({
        zipcode: body.zipcode,
        orderItems: body.orderItems,
      });
    } catch (err: any) {
      const status = err?.status ?? 500;
      const message =
        typeof err?.message === 'string' && err.message.trim()
          ? err.message
          : 'Erro ao calcular frete.';

      ctx.status = status;
      ctx.body = { error: { message } };
    }
  },
});
