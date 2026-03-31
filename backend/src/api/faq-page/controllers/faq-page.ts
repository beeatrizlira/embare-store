/**
 * faq-page controller
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreController(
  'api::faq-page.faq-page' as any,
  ({ strapi }) => ({
    async publicPage(ctx) {
      const faqPageService = strapi.service('api::faq-page.faq-page' as any) as any;
      const page = await faqPageService.getPublicPage();

      ctx.body = {
        data: page,
      };
    },
  }),
);
