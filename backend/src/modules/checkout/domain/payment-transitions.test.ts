import { describe, expect, it } from 'vitest';
import { transitionFor } from './payment-transitions';

describe('transitionFor', () => {
  it('paid: de unpaid ou failed para pedido pago', () => {
    expect(transitionFor('paid')).toEqual({
      from: ['unpaid', 'failed'],
      to: { status: 'paid', paymentStatus: 'paid' },
    });
  });

  it('PAY-13: failed: so de unpaid para payment_failed', () => {
    expect(transitionFor('failed')).toEqual({
      from: ['unpaid'],
      to: { status: 'payment_failed', paymentStatus: 'failed' },
    });
  });

  it('PAY-14: expired: de unpaid ou failed para canceled, sem mudar o pagamento', () => {
    expect(transitionFor('expired')).toEqual({
      from: ['unpaid', 'failed'],
      to: { status: 'canceled' },
    });
  });

  it('refunded: de paid ou partially_refunded para refunded', () => {
    expect(transitionFor('refunded')).toEqual({
      from: ['paid', 'partially_refunded'],
      to: { status: 'refunded', paymentStatus: 'refunded' },
    });
  });

  it('partially_refunded: so de paid, mudando apenas o pagamento', () => {
    expect(transitionFor('partially_refunded')).toEqual({
      from: ['paid'],
      to: { paymentStatus: 'partially_refunded' },
    });
  });

  it('PAY-10: pending nao muda nada', () => {
    expect(transitionFor('pending')).toBeNull();
  });

  it('ignored nao muda nada', () => {
    expect(transitionFor('ignored')).toBeNull();
  });

  it('PAY-36: falha e expiracao nao partem de pedido pago', () => {
    expect(transitionFor('failed')?.from).not.toContain('paid');
    expect(transitionFor('expired')?.from).not.toContain('paid');
    expect(transitionFor('failed')?.from).not.toContain('partially_refunded');
    expect(transitionFor('expired')?.from).not.toContain('partially_refunded');
  });
});
