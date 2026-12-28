import type { StrapiApp } from '@strapi/strapi/admin';
import { ShoppingCart } from '@strapi/icons';
import { READ_ORDERS } from './pages/orders/permissions';

export default {
  config: {
    locales: ['pt-BR'],
  },
  register(app: StrapiApp) {
    app.addMenuLink({
      to: 'pedidos',
      icon: ShoppingCart,
      intlLabel: { id: 'pedidos-admin.menu', defaultMessage: 'Pedidos' },
      permissions: READ_ORDERS as Parameters<StrapiApp['addMenuLink']>[0]['permissions'],
      position: 2,
      Component: () => import('./pages/orders'),
    });
  },
  bootstrap() {},
};
