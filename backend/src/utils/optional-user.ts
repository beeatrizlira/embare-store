import type { Core } from '@strapi/strapi';

export async function resolveOptionalUser(strapi: Core.Strapi, ctx: any) {
  if (ctx.state?.user) return ctx.state.user;

  try {
    const payload = await strapi.plugin('users-permissions').service('jwt').getToken(ctx);
    if (!payload?.id) return null;

    const user = await strapi
      .plugin('users-permissions')
      .service('user')
      .fetchAuthenticatedUser(payload.id);

    return user && !user.blocked ? user : null;
  } catch {
    return null;
  }
}
