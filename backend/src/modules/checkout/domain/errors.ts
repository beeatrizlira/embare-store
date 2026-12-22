export class CheckoutError extends Error {
  constructor(readonly publicMessage: string) {
    super(publicMessage);
    this.name = new.target.name;
  }
}

export class InvalidCheckoutInputError extends CheckoutError {}

export class InvalidPaymentMethodError extends CheckoutError {
  constructor() {
    super('Escolha a forma de pagamento.');
  }
}

export class NonPositiveTotalError extends CheckoutError {
  constructor() {
    super('Total do pedido deve ser maior que zero.');
  }
}

export class PaymentUnavailableError extends CheckoutError {
  constructor() {
    super('Não foi possível iniciar o pagamento. Tente novamente.');
  }
}

export class CheckoutNotFoundError extends CheckoutError {
  constructor() {
    super('Não encontramos este pedido.');
  }
}
