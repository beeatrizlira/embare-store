import { CheckoutNotFoundError } from '../domain/errors';
import type { PaymentMethod } from '../domain/payment-method';
import type { OrderStatus, PaymentStatus } from '../domain/payment-transitions';
import type { OrderRepository } from './ports';

const PUBLIC_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export interface PublicCheckoutStatus {
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  total: number;
}

export class GetCheckoutStatus {
  constructor(private readonly deps: { orders: OrderRepository }) {}

  async execute(token: unknown): Promise<PublicCheckoutStatus> {
    if (typeof token !== 'string' || !PUBLIC_TOKEN_PATTERN.test(token)) {
      throw new CheckoutNotFoundError();
    }

    const order = await this.deps.orders.findByPublicToken(token);
    if (!order) throw new CheckoutNotFoundError();

    return {
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      total: order.total.toReais(),
    };
  }
}
