/**
 * terms-page controller
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreController(
  'api::terms-page.terms-page' as any,
  ({ strapi }) => ({
    async publicPage(ctx) {
      const termsPageService = strapi.service(
        'api::terms-page.terms-page' as any,
      ) as any;
      const page = await termsPageService.getPublicPage();

      ctx.body = {
        data: page,
      };
    },
  }),
);
