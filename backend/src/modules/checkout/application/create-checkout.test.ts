import { beforeEach, describe, expect, it } from 'vitest';
import {
  InvalidCheckoutInputError,
  InvalidPaymentMethodError,
  NonPositiveTotalError,
  PaymentUnavailableError,
} from '../domain/errors';
import { Money } from '../domain/money';
import { CreateCheckout, type CreateCheckoutInput } from './create-checkout';
import { PaymentProviderRejectedError, PaymentProviderUnavailableError } from './ports';
import {
  FakeCatalog,
  FakeCouponValidator,
  FakeLogger,
  FakePaymentGateway,
  FakeShippingQuoter,
  InMemoryOrderRepository,
} from './testing/fakes';

const RECIPIENT = {
  name: 'Cliente Teste',
  cpf: '12345678909',
  email: 'cliente@teste.local',
  phone: '11999999999',
  zipcode: '01001-000',
  street: 'Rua A',
  number: '1',
  neighborhood: 'Centro',
  city: 'Sao Paulo',
  state: 'SP',
};

let catalog: FakeCatalog;
let coupons: FakeCouponValidator;
let shipping: FakeShippingQuoter;
let orders: InMemoryOrderRepository;
let payments: FakePaymentGateway;
let logger: FakeLogger;
let useCase: CreateCheckout;

beforeEach(() => {
  catalog = new FakeCatalog();
  catalog.add(10, 'Anel', 10_000);
  catalog.add(11, 'Brinco', 10_000);
  coupons = new FakeCouponValidator();
  coupons.add('DEZ', 7, 2_000);
  shipping = new FakeShippingQuoter();
  orders = new InMemoryOrderRepository();
  payments = new FakePaymentGateway();
  logger = new FakeLogger();
  useCase = new CreateCheckout({ catalog, coupons, shipping, orders, payments, logger });
});

const input = (overrides: Partial<CreateCheckoutInput> & Record<string, unknown> = {}): CreateCheckoutInput => ({
  items: [
    { productId: 10, quantity: 1 },
    { productId: 11, quantity: 1 },
  ],
  recipient: RECIPIENT,
  customerEmail: 'cliente@teste.local',
  couponCode: 'dez',
  shippingServiceId: 1,
  paymentMethod: 'pix',
  userId: null,
  ...overrides,
});

const cents = (values: Money[]) => values.map((value) => value.cents);

describe('CreateCheckout com Pix', () => {
  it('PAY-05: aplica 5% sobre produtos depois do cupom e soma o frete', async () => {
    await useCase.execute(input());

    const totals = orders.orders[0].draft!.totals;
    expect(totals.subtotal.cents).toBe(20_000);
    expect(totals.couponDiscount.cents).toBe(2_000);
    expect(totals.pixDiscount.cents).toBe(900);
    expect(totals.shipping.cents).toBe(1_500);
    expect(totals.total.cents).toBe(18_600);
  });

  it('PAY-08: registra a forma de pagamento e o desconto Pix no pedido', async () => {
    await useCase.execute(input());

    const draft = orders.orders[0].draft!;
    expect(draft.paymentMethod).toBe('pix');
    expect(draft.totals.pixDiscount.cents).toBe(900);
  });

  it('ASA-01/ASA-02: pede ao gateway um checkout Pix com as linhas ja descontadas, o frete, o token e a cliente', async () => {
    await useCase.execute(input());

    expect(payments.requests).toHaveLength(1);
    const request = payments.requests[0];
    expect(request.method).toBe('pix');
    expect(request.orderId).toBe(orders.orders[0].id);
    expect(request.publicToken).toBe(orders.orders[0].publicToken);
    expect(request.customer).toEqual({
      name: 'Cliente Teste',
      cpf: '12345678909',
      email: 'cliente@teste.local',
      phone: '11999999999',
      zipcode: '01001000',
      street: 'Rua A',
      number: '1',
      complement: '',
      neighborhood: 'Centro',
    });
    expect(request.lines.map((line) => line.name)).toEqual(['Anel', 'Brinco', 'Frete - Correios PAC']);
    expect(cents(request.lines.map((line) => line.amount))).toEqual([8_550, 8_550, 1_500]);
  });

  it('ASA-03: vincula o checkout ao pedido e devolve a URL de pagamento com os totais em reais', async () => {
    const result = await useCase.execute(input());

    expect(orders.orders[0].paymentCheckoutId).toBe('chk_fake1');
    expect(orders.orders[0]).toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid' });
    expect(result).toEqual({
      orderId: orders.orders[0].id,
      orderNumber: orders.orders[0].orderNumber,
      paymentMethod: 'pix',
      subtotal: 200,
      discountTotal: 20,
      pixDiscount: 9,
      shippingTotal: 15,
      total: 186,
      couponCode: 'DEZ',
      checkoutUrl: 'https://asaas.test/checkout/1',
    });
  });

  it('consulta cupom com o subtotal e o cliente, e frete com o CEP e o servico escolhidos', async () => {
    await useCase.execute(input({ userId: 42 }));

    expect(coupons.calls).toHaveLength(1);
    expect(coupons.calls[0].code).toBe('DEZ');
    expect(coupons.calls[0].subtotal.cents).toBe(20_000);
    expect(coupons.calls[0].customer).toEqual({ email: 'cliente@teste.local', userId: 42 });
    expect(shipping.calls[0]).toEqual({
      zipcode: '01001000',
      items: [
        { productId: 10, productVariantId: null, quantity: 1 },
        { productId: 11, productVariantId: null, quantity: 1 },
      ],
      serviceId: 1,
    });
  });
});

describe('CreateCheckout com cartao', () => {
  it('PAY-16: total sem desconto Pix', async () => {
    await useCase.execute(input({ paymentMethod: 'card' }));

    const totals = orders.orders[0].draft!.totals;
    expect(totals.pixDiscount.cents).toBe(0);
    expect(totals.total.cents).toBe(19_500);
  });

  it('PAY-15: pede ao gateway uma sessao de cartao com o cupom rateado', async () => {
    await useCase.execute(input({ paymentMethod: 'card' }));

    const request = payments.requests[0];
    expect(request.method).toBe('card');
    expect(cents(request.lines.map((line) => line.amount))).toEqual([9_000, 9_000, 1_500]);
  });

  it('PAY-08: registra cartao com desconto Pix zero', async () => {
    await useCase.execute(input({ paymentMethod: 'card' }));

    expect(orders.orders[0].draft!.paymentMethod).toBe('card');
    expect(orders.orders[0].draft!.totals.pixDiscount.cents).toBe(0);
  });
});

describe('CreateCheckout: entradas invalidas', () => {
  it.each([undefined, 'boleto', 'PIX ', 3])(
    'PAY-04: forma de pagamento %s e recusada sem criar pedido nem sessao',
    async (paymentMethod) => {
      await expect(useCase.execute(input({ paymentMethod }))).rejects.toThrow(
        new InvalidPaymentMethodError(),
      );
      expect(orders.orders).toHaveLength(0);
      expect(payments.requests).toHaveLength(0);
    },
  );

  it('PAY-09: ignora total, desconto e preco enviados pelo navegador', async () => {
    await useCase.execute(
      input({
        total: 1,
        subtotal: 1,
        discountTotal: 999,
        pixDiscount: 999,
        shipping_price: 0,
        items: [
          { productId: 10, quantity: 1, price: 1, unitPrice: 1, lineTotal: 1 },
          { productId: 11, quantity: 1, price: 1 },
        ],
      }),
    );

    const totals = orders.orders[0].draft!.totals;
    expect(totals.subtotal.cents).toBe(20_000);
    expect(totals.shipping.cents).toBe(1_500);
    expect(totals.total.cents).toBe(18_600);
    expect(cents(payments.requests[0].lines.map((line) => line.amount))).toEqual([8_550, 8_550, 1_500]);
  });

  it('PAY-30: total zero e recusado sem criar pedido', async () => {
    coupons.add('TUDO', 8, 20_000);
    shipping.quoteResult = { ...shipping.quoteResult, price: Money.zero() };

    await expect(useCase.execute(input({ couponCode: 'TUDO' }))).rejects.toThrow(
      new NonPositiveTotalError(),
    );
    expect(orders.orders).toHaveLength(0);
  });

  it('recusa checkout sem e-mail', async () => {
    await expect(useCase.execute(input({ customerEmail: '  ' }))).rejects.toThrow(
      new InvalidCheckoutInputError('Informe um email valido para continuar com o pagamento.'),
    );
    expect(orders.orders).toHaveLength(0);
  });

  it('recusa destinatario incompleto sem criar pedido', async () => {
    await expect(useCase.execute(input({ recipient: { ...RECIPIENT, street: '' } }))).rejects.toThrow(
      InvalidCheckoutInputError,
    );
    expect(orders.orders).toHaveLength(0);
  });
});

describe('CreateCheckout: falha do gateway', () => {
  it.each([
    ['Asaas indisponivel', new PaymentProviderUnavailableError('Asaas POST /checkouts [503]: '), '[503]'],
    ['erro inesperado', new Error('falha qualquer'), 'falha qualquer'],
  ])('ASA-32 (%s): cancela o pedido, registra o erro com o id e lanca PaymentUnavailableError', async (_case, failure, logged) => {
    payments.failure = failure;

    const error = await useCase.execute(input()).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PaymentUnavailableError);
    expect((error as PaymentUnavailableError).publicMessage).toBe('Não foi possível iniciar o pagamento. Tente novamente.');
    const order = orders.orders[0];
    expect(order.status).toBe('canceled');
    expect(order.paymentCheckoutId).toBeNull();
    expect(logger.errors).toHaveLength(1);
    expect(logger.errors[0].message).toContain(`pedido ${order.id}`);
    for (const personal of [RECIPIENT.email, RECIPIENT.cpf, RECIPIENT.phone]) {
      expect(`${logger.errors[0].message} ${loggedDetail()}`).not.toContain(personal);
    }
    expect(loggedDetail()).toContain(logged);
  });

  it('ASA-33: recusa do Asaas cancela o pedido e lanca InvalidCheckoutInputError com a mensagem de conferir os dados', async () => {
    payments.failure = new PaymentProviderRejectedError('Asaas POST /checkouts [400]: invalid_phoneNumber');

    const error = await useCase.execute(input()).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(InvalidCheckoutInputError);
    expect((error as InvalidCheckoutInputError).publicMessage).toBe(
      'Confira nome, CPF, celular e endereço e tente novamente.',
    );
    const order = orders.orders[0];
    expect(order.status).toBe('canceled');
    expect(order.paymentCheckoutId).toBeNull();
    expect(logger.errors[0].message).toContain(`pedido ${order.id}`);
  });

  it('ASA-34: o log da falha traz status HTTP e código do Asaas, sem dados pessoais da cliente', async () => {
    payments.failure = new PaymentProviderRejectedError('Asaas POST /checkouts [400]: invalid_phoneNumber');

    await useCase.execute(input()).catch(() => undefined);

    const logged = `${logger.errors[0].message} ${loggedDetail()}`;
    expect(logged).toContain('[400]');
    expect(logged).toContain('invalid_phoneNumber');
    expect(logged).not.toContain(RECIPIENT.email);
    expect(logged).not.toContain(RECIPIENT.cpf);
    expect(logged).not.toContain(RECIPIENT.phone);
  });
});

function loggedDetail(): string {
  const detail = logger.errors[0]?.error;
  return detail instanceof Error ? detail.message : '';
}
