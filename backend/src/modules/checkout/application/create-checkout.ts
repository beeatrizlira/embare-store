import { normalizeCartItems } from '../../../utils/cart';
import { InvalidCheckoutInputError, PaymentUnavailableError } from '../domain/errors';
import { Money } from '../domain/money';
import { parsePaymentMethod, type PaymentMethod } from '../domain/payment-method';
import { calculateOrderTotals, discountedLines } from '../domain/pricing';
import {
  PaymentProviderRejectedError,
  type CheckoutOpener,
  type CheckoutRequest,
  type CouponValidator,
  type CreatedCheckout,
  type CreatedOrder,
  type Logger,
  type OrderRepository,
  type PricedLine,
  type ProductCatalog,
  type Recipient,
  type SessionLine,
  type ShippingQuote,
  type ShippingQuoter,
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
  checkoutUrl: string;
}

export interface CreateCheckoutDeps {
  catalog: ProductCatalog;
  coupons: CouponValidator;
  shipping: ShippingQuoter;
  orders: OrderRepository;
  payments: CheckoutOpener;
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

const REJECTED_MESSAGE = 'Confira nome, CPF, celular e endereço e tente novamente.';

function checkoutCustomer(recipient: Recipient): CheckoutRequest['customer'] {
  const { name, cpf, email, phone, zipcode, street, number, complement, neighborhood } = recipient;
  return { name, cpf, email, phone, zipcode, street, number, complement, neighborhood };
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
    const checkout = await this.openCheckout(order, {
      orderId: order.id,
      publicToken: order.publicToken,
      method: paymentMethod,
      lines: sessionLines(lines, amounts, shipping),
      customer: checkoutCustomer(recipient),
    });
    await this.deps.orders.attachCheckout(order.id, checkout.checkoutId);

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
      checkoutUrl: checkout.url,
    };
  }

  private async openCheckout(order: CreatedOrder, request: CheckoutRequest): Promise<CreatedCheckout> {
    try {
      return await this.deps.payments.createCheckout(request);
    } catch (error) {
      this.deps.logger.error(`[checkout] falha ao criar o checkout de pagamento do pedido ${order.id}`, error);
      await this.deps.orders.cancel(order.id);
      if (error instanceof PaymentProviderRejectedError) throw new InvalidCheckoutInputError(REJECTED_MESSAGE);
      throw new PaymentUnavailableError();
    }
  }
}
