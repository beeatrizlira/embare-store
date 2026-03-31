/**
 * cupom controller
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreController(
  'api::cupom.cupom',
  ({ strapi }) => ({
    async validate(ctx) {
      const { code, subtotal, customerEmail } = ctx.request.body ?? {};
      const userId = ctx.state.user?.id;

      const service = strapi.service('api::cupom.cupom') as any;
      ctx.body = await service.validateForSubtotal(
        code,
        subtotal,
        customerEmail,
        userId,
      );
    },
  }),
);
