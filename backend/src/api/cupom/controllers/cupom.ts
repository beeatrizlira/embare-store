import { factories } from '@strapi/strapi';
import { resolveOptionalUser } from '../../../utils/optional-user';

export default factories.createCoreController(
  'api::cupom.cupom',
  ({ strapi }) => ({
    async validate(ctx) {
      const { code, subtotal, customerEmail } = ctx.request.body ?? {};
      const userId = (await resolveOptionalUser(strapi, ctx))?.id;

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
