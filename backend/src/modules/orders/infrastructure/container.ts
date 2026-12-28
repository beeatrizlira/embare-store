import type { Core } from '@strapi/strapi';
import { ChangeOrderStatus } from '../application/change-order-status';
import { GenerateLabel } from '../application/generate-label';
import { GetOrderDetail } from '../application/get-order-detail';
import { ListOrders } from '../application/list-orders';
import type { Clock } from '../application/ports';
import { MelhorEnvioLabelProvider } from './melhor-envio/label-provider';
import { StrapiAdminOrderRepository } from './strapi/admin-order-repository';

export interface OrdersModule {
  listOrders: ListOrders;
  getOrderDetail: GetOrderDetail;
  changeOrderStatus: ChangeOrderStatus;
  generateLabel: GenerateLabel;
}

const systemClock: Clock = { now: () => new Date() };

export function buildOrdersModule(strapi: Core.Strapi): OrdersModule {
  const orders = new StrapiAdminOrderRepository(strapi);
  const labels = new MelhorEnvioLabelProvider(strapi);
  const logger = strapi.log;

  return {
    listOrders: new ListOrders({ orders }),
    getOrderDetail: new GetOrderDetail({ orders }),
    changeOrderStatus: new ChangeOrderStatus({ orders, clock: systemClock, logger }),
    generateLabel: new GenerateLabel({ orders, labels, clock: systemClock, logger }),
  };
}
