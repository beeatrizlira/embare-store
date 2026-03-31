import type { StrapiApp } from '@strapi/strapi/admin';

export default {
  config: {
    locales: ['pt-BR'],
  },
  bootstrap(app: StrapiApp) {
    // Customizações do admin podem ser adicionadas aqui
  },
};
