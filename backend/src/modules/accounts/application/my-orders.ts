import type { CustomerOrderDetail, CustomerOrderSummary } from '../domain/customer-order-view';
import { NotFoundError } from './errors';
import type { CustomerOrders, OrderOwner } from './ports';

export const ORDERS_PAGE_SIZE = 10;

export interface MyOrdersDeps {
  orders: CustomerOrders;
}

export interface MyOrdersPage {
  rows: CustomerOrderSummary[];
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
}

function pageNumber(raw: unknown): number {
  const page = Number(raw);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

export class ListMyOrders {
  constructor(private readonly deps: MyOrdersDeps) {}

  async execute({ userId, email, page: rawPage }: OrderOwner & { page?: unknown }): Promise<MyOrdersPage> {
    const page = pageNumber(rawPage);
    const { rows, total } = await this.deps.orders.list({ userId, email }, page, ORDERS_PAGE_SIZE);
    return { rows, page, pageSize: ORDERS_PAGE_SIZE, pageCount: Math.max(Math.ceil(total / ORDERS_PAGE_SIZE), 1), total };
  }
}

export class GetMyOrder {
  constructor(private readonly deps: MyOrdersDeps) {}

  async execute({ userId, email, orderNumber }: OrderOwner & { orderNumber?: unknown }): Promise<CustomerOrderDetail> {
    if (typeof orderNumber !== 'string' || orderNumber === '') throw new NotFoundError();
    const order = await this.deps.orders.findByNumber({ userId, email }, orderNumber);
    if (!order) throw new NotFoundError();
    return order;
  }
}
