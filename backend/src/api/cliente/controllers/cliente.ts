/**
 * cliente controller
 */

import { factories } from '@strapi/strapi';
import { buildAccountsModule } from '../../../modules/accounts/infrastructure/container';
import { respondWithAccountError } from '../../../modules/accounts/infrastructure/http/account-error-response';

const identityOf = (ctx: any) => ({ userId: ctx.state.user.id, email: ctx.state.user.email });

export default factories.createCoreController('api::cliente.cliente', ({ strapi }) => {
  const accounts = buildAccountsModule(strapi);

  return {
    async me(ctx) {
      ctx.body = { data: await accounts.getProfile.execute(identityOf(ctx)) };
    },

    async updateMe(ctx) {
      try {
        ctx.body = { data: await accounts.updateProfile.execute({ ...identityOf(ctx), data: ctx.request.body }) };
      } catch (error) {
        respondWithAccountError(ctx, error);
      }
    },
  };
});
