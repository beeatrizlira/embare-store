/**
 * about-page controller
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreController(
  'api::about-page.about-page' as any,
  ({ strapi }) => ({
    async publicPage(ctx) {
      const aboutPageService = strapi.service(
        'api::about-page.about-page' as any,
      ) as any;
      const page = await aboutPageService.getPublicPage();

      ctx.body = {
        data: page,
      };
    },
  }),
);
