import { normalizeCartItems } from '../../../utils/cart';
import { InvalidCheckoutInputError, PaymentUnavailableError } from '../domain/errors';
import { Money } from '../domain/money';
import { parsePaymentMethod, type PaymentMethod } from '../domain/payment-method';
import { calculateOrderTotals, discountedLines } from '../domain/pricing';
import type {
  CouponValidator,
  CreatedOrder,
  CreatedSession,
  Logger,
  OrderRepository,
  PaymentGateway,
  PricedLine,
  ProductCatalog,
  SessionLine,
  ShippingQuote,
  ShippingQuoter,
} from './ports';
import { normalizeEmail, normalizeRecipient } from './recipient';

export interface CreateCheckoutInput {
  items: unknown;
  recipient: unknown;
  customerEmail: unknown;
  couponCode?: unknown;
  shippingServiceId: unknown;
  paymentMethod: unknown;
  userId: number | null;
}

export interface CreateCheckoutResult {
  orderId: number;
  orderNumber: string;
  paymentMethod: PaymentMethod;
  subtotal: number;
  discountTotal: number;
  pixDiscount: number;
  shippingTotal: number;
  total: number;
  couponCode: string | null;
  stripeCheckoutSessionId: string;
  checkoutUrl: string;
}

export interface CreateCheckoutDeps {
  catalog: ProductCatalog;
  coupons: CouponValidator;
  shipping: ShippingQuoter;
  orders: OrderRepository;
  payments: PaymentGateway;
  logger: Logger;
}

function toPositiveInteger(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function normalizeCouponCode(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

function lineName(line: PricedLine): string {
  const base = line.variantDescription ? `${line.name} (${line.variantDescription})` : line.name;
  return line.quantity > 1 ? `${base} x${line.quantity}` : base;
}

function sessionLines(lines: PricedLine[], amounts: Money[], shipping: ShippingQuote): SessionLine[] {
  const products = lines.map((line, index) => ({
    name: lineName(line),
    amount: amounts[index],
    ...(line.imageUrl ? { imageUrl: line.imageUrl } : {}),
  }));
  if (shipping.price.isZero()) return products;
  return [...products, { name: `Frete - ${shipping.carrier} ${shipping.name}`, amount: shipping.price }];
}

export class CreateCheckout {
  constructor(private readonly deps: CreateCheckoutDeps) {}

  async execute(input: CreateCheckoutInput): Promise<CreateCheckoutResult> {
    const paymentMethod = parsePaymentMethod(input.paymentMethod);
    const customerEmail = normalizeEmail(input.customerEmail);
    if (!customerEmail) {
      throw new InvalidCheckoutInputError('Informe um email valido para continuar com o pagamento.');
    }

    const cartItems = normalizeCartItems(input.items);
    const recipient = normalizeRecipient(input.recipient, customerEmail);
    const lines = await this.deps.catalog.price(cartItems);
    const subtotal = lines.reduce((sum, line) => sum.plus(line.lineTotal), Money.zero());

    const couponCode = normalizeCouponCode(input.couponCode);
    const coupon = couponCode
      ? await this.deps.coupons.validate(couponCode, subtotal, { email: customerEmail, userId: input.userId })
      : null;

    const shipping = await this.deps.shipping.quote(
      recipient.zipcode,
      cartItems,
      toPositiveInteger(input.shippingServiceId),
    );

    const totals = calculateOrderTotals({
      lines: lines.map((line) => line.lineTotal),
      couponDiscount: coupon?.discount ?? Money.zero(),
      shipping: shipping.price,
      method: paymentMethod,
    });

    const order = await this.deps.orders.create({
      customerEmail,
      userId: input.userId,
      paymentMethod,
      lines,
      totals,
      coupon,
      shipping,
      recipient,
    });

    const amounts = discountedLines(
      lines.map((line) => line.lineTotal),
      totals.couponDiscount.plus(totals.pixDiscount),
    );
    const session = await this.openSession(order, {
      orderId: order.id,
      method: paymentMethod,
      customerEmail,
      lines: sessionLines(lines, amounts, shipping),
    });
    await this.deps.orders.attachSession(order.id, session.sessionId, session.paymentIntentId);

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      paymentMethod,
      subtotal: totals.subtotal.toReais(),
      discountTotal: totals.couponDiscount.toReais(),
      pixDiscount: totals.pixDiscount.toReais(),
      shippingTotal: totals.shipping.toReais(),
      total: totals.total.toReais(),
      couponCode: coupon?.code ?? null,
      stripeCheckoutSessionId: session.sessionId,
      checkoutUrl: session.url,
    };
  }

  private async openSession(
    order: CreatedOrder,
    request: Parameters<PaymentGateway['createSession']>[0],
  ): Promise<CreatedSession> {
    try {
      return await this.deps.payments.createSession(request);
    } catch (error) {
      this.deps.logger.error(`[checkout] falha ao criar a sessao de pagamento do pedido ${order.id}`, error);
      await this.deps.orders.cancel(order.id);
      throw new PaymentUnavailableError();
    }
  }
}
