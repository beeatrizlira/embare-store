import { describe, expect, it } from 'vitest';
import { deriveSuccessView } from './successView';

const status = (status: string, paymentStatus: string) => ({
  found: true as const,
  status: { orderNumber: 'PED-1', status, paymentStatus, paymentMethod: 'pix' as const, total: 110 },
});

describe('deriveSuccessView', () => {
  it('PAY-18: pendente antes de 60 s continua confirmando', () => {
    expect(deriveSuccessView(status('pending_payment', 'unpaid'), 59_999)).toBe('confirming');
  });

  it('PAY-22: pendente aos 60 s esgota o tempo', () => {
    expect(deriveSuccessView(status('pending_payment', 'unpaid'), 60_000)).toBe('timeout');
  });

  it.each(['paid', 'partially_refunded'])('PAY-19: paymentStatus %s confirma o pedido', (paymentStatus) => {
    expect(deriveSuccessView(status('paid', paymentStatus), 0)).toBe('confirmed');
  });

  it.each([
    ['payment_failed', 'failed'],
    ['canceled', 'unpaid'],
    ['refunded', 'refunded'],
  ])('PAY-21: status %s com pagamento %s nao foi concluido', (orderStatus, paymentStatus) => {
    expect(deriveSuccessView(status(orderStatus, paymentStatus), 0)).toBe('not_completed');
  });

  it('PAY-24: pedido nao encontrado', () => {
    expect(deriveSuccessView({ found: false }, 0)).toBe('not_found');
  });

  it('sem resposta ainda continua confirmando ate 60 s', () => {
    expect(deriveSuccessView(null, 3_000)).toBe('confirming');
    expect(deriveSuccessView(null, 60_000)).toBe('timeout');
  });
});
