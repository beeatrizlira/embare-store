import type { Core } from '@strapi/strapi';
import { buildAccountsModule } from '../../../modules/accounts/infrastructure/container';
import { respondWithAccountError } from '../../../modules/accounts/infrastructure/http/account-error-response';

type Body = Record<string, unknown>;

const bodyOf = (ctx: any): Body => {
  const body = ctx.request.body;
  return body && typeof body === 'object' ? body : {};
};

const handle = (work: (ctx: any) => Promise<unknown>) => async (ctx: any) => {
  try {
    ctx.body = await work(ctx);
  } catch (error) {
    respondWithAccountError(ctx, error);
  }
};

const OK = { ok: true };

export default ({ strapi }: { strapi: Core.Strapi }) => {
  const accounts = buildAccountsModule(strapi);

  return {
    register: handle(async (ctx) => {
      const { name, email, password } = bodyOf(ctx);
      await accounts.registerAccount.execute({ name, email, password });
      return OK;
    }),

    confirm: handle(async (ctx) => {
      await accounts.confirmEmail.execute(bodyOf(ctx).confirmation);
      return OK;
    }),

    resendConfirmation: handle(async (ctx) => {
      await accounts.resendConfirmation.execute(bodyOf(ctx).email);
      return OK;
    }),

    logIn: handle(async (ctx) => {
      const { email, password } = bodyOf(ctx);
      return accounts.logIn.execute({ email, password });
    }),

    forgotPassword: handle(async (ctx) => {
      await accounts.requestPasswordReset.execute(bodyOf(ctx).email);
      return OK;
    }),

    resetPassword: handle(async (ctx) => {
      const { code, password, passwordConfirmation } = bodyOf(ctx);
      await accounts.resetPassword.execute({ code, password, passwordConfirmation });
      return OK;
    }),

    changePassword: handle(async (ctx) => {
      const { currentPassword, password, passwordConfirmation } = bodyOf(ctx);
      return accounts.changePassword.execute({ userId: ctx.state.user.id, currentPassword, password, passwordConfirmation });
    }),

    deleteAccount: handle(async (ctx) => {
      await accounts.deleteAccount.execute({ userId: ctx.state.user.id, password: bodyOf(ctx).password });
      return OK;
    }),
  };
};
