/**
 * privacy-page controller
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreController(
  'api::privacy-page.privacy-page' as any,
  ({ strapi }) => ({
    async publicPage(ctx) {
      const privacyPageService = strapi.service(
        'api::privacy-page.privacy-page' as any,
      ) as any;
      const page = await privacyPageService.getPublicPage();

      ctx.body = {
        data: page,
      };
    },
  }),
);
