import { CheckoutNotFoundError } from '../domain/errors';
import type { PaymentMethod } from '../domain/payment-method';
import type { OrderStatus, PaymentStatus } from '../domain/payment-transitions';
import type { OrderRepository } from './ports';

const SESSION_ID_PATTERN = /^cs_(test|live)_[A-Za-z0-9]{1,200}$/;

export interface PublicCheckoutStatus {
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  total: number;
}

export class GetCheckoutStatus {
  constructor(private readonly deps: { orders: OrderRepository }) {}

  async execute(sessionId: unknown): Promise<PublicCheckoutStatus> {
    if (typeof sessionId !== 'string' || !SESSION_ID_PATTERN.test(sessionId)) {
      throw new CheckoutNotFoundError();
    }

    const order = await this.deps.orders.findBySessionId(sessionId);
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
