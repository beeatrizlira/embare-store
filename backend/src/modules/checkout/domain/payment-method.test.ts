import { describe, expect, it } from 'vitest';
import {
  CheckoutError,
  CheckoutNotFoundError,
  InvalidCheckoutInputError,
  InvalidPaymentMethodError,
  NonPositiveTotalError,
  PaymentUnavailableError,
} from './errors';
import { parsePaymentMethod } from './payment-method';

describe('parsePaymentMethod', () => {
  it.each(['pix', 'card'])('aceita "%s"', (value) => {
    expect(parsePaymentMethod(value)).toBe(value);
  });

  it.each([
    ['ausente', undefined],
    ['nulo', null],
    ['boleto', 'boleto'],
    ['maiusculo com espaco', 'PIX '],
    ['numero', 1],
  ])('rejeita valor %s com a mensagem publica do PAY-04', (_label, value) => {
    expect(() => parsePaymentMethod(value)).toThrow(InvalidPaymentMethodError);
    expect(() => parsePaymentMethod(value)).toThrow('Escolha a forma de pagamento.');
  });
});

describe('erros do checkout', () => {
  it.each([
    [new InvalidPaymentMethodError(), 'Escolha a forma de pagamento.'],
    [new NonPositiveTotalError(), 'Total do pedido deve ser maior que zero.'],
    [new PaymentUnavailableError(), 'Não foi possível iniciar o pagamento. Tente novamente.'],
    [new CheckoutNotFoundError(), 'Não encontramos este pedido.'],
    [new InvalidCheckoutInputError('Cupom invalido.'), 'Cupom invalido.'],
  ])('%s expoe a mensagem publica e herda de CheckoutError', (error, message) => {
    expect(error).toBeInstanceOf(CheckoutError);
    expect(error.publicMessage).toBe(message);
    expect(error.message).toBe(message);
  });
});
