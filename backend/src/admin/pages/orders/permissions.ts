import type { Permission } from '@strapi/strapi/admin';

const ORDER_SUBJECT = 'api::pedido.pedido';

type RequiredPermission = Pick<Permission, 'action' | 'subject'>;

export const READ_ORDERS: RequiredPermission[] = [
  { action: 'plugin::content-manager.explorer.read', subject: ORDER_SUBJECT },
];

export const UPDATE_ORDERS: RequiredPermission[] = [
  { action: 'plugin::content-manager.explorer.update', subject: ORDER_SUBJECT },
];
