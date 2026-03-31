/**
 * cliente controller
 */

import { factories } from '@strapi/strapi';

async function getOrCreateClienteByUserId(strapi: any, user: any) {
  const existing = await strapi.db.query('api::cliente.cliente').findOne({
    where: { user: { id: user.id } },
    select: [
      'id',
      'fullName',
      'phone',
      'cpf',
      'birthDate',
      'defaultShippingAddress',
      'defaultBillingAddress',
      'isActive',
      'createdAt',
      'updatedAt',
    ],
    populate: { user: { select: ['id', 'email', 'username'] } },
  });

  if (existing) return existing;

  return strapi.db.query('api::cliente.cliente').create({
    data: {
      user: user.id,
      fullName: user.username ?? null,
      isActive: true,
    },
    populate: { user: { select: ['id', 'email', 'username'] } },
  });
}

export default factories.createCoreController(
  'api::cliente.cliente',
  ({ strapi }) => ({
    async me(ctx) {
      const user = ctx.state.user;
      if (!user) {
        return ctx.unauthorized('Autenticacao obrigatoria.');
      }

      const cliente = await getOrCreateClienteByUserId(strapi, user);
      ctx.body = { data: cliente };
    },

    async updateMe(ctx) {
      const user = ctx.state.user;
      if (!user) {
        return ctx.unauthorized('Autenticacao obrigatoria.');
      }

      const cliente = await getOrCreateClienteByUserId(strapi, user);
      const allowedFields = [
        'fullName',
        'phone',
        'cpf',
        'birthDate',
        'defaultShippingAddress',
        'defaultBillingAddress',
      ];

      const payload = ctx.request.body ?? {};
      const data: Record<string, unknown> = {};

      for (const field of allowedFields) {
        if (payload[field] !== undefined) {
          data[field] = payload[field];
        }
      }

      const updated = await strapi.db.query('api::cliente.cliente').update({
        where: { id: cliente.id },
        data,
        populate: { user: { select: ['id', 'email', 'username'] } },
      });

      ctx.body = { data: updated };
    },
  }),
);
