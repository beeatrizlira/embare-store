import { describe, expect, it } from 'vitest';
import {
  availableActions,
  guardFor,
  normalizeTrackingCode,
  refusalFor,
  type ActionableOrder,
  type OrderAction,
  type OrderStatus,
  type PaymentStatus,
} from './order-actions';

const PAYMENT_BY_STATUS: Record<OrderStatus, PaymentStatus> = {
  pending_payment: 'unpaid',
  paid: 'paid',
  processing: 'paid',
  shipped: 'paid',
  delivered: 'paid',
  canceled: 'unpaid',
  payment_failed: 'failed',
  refunded: 'refunded',
};

const order = (status: OrderStatus, overrides: Partial<ActionableOrder> = {}): ActionableOrder => ({
  status,
  paymentStatus: PAYMENT_BY_STATUS[status],
  needsReview: false,
  hasLabel: false,
  ...overrides,
});

const SHIP_REFUSAL = 'Só dá para marcar como enviado um pedido pago ou em preparação.';
const DELIVER_REFUSAL = 'Só dá para marcar como entregue um pedido enviado.';
const PAID_CANCEL_REFUSAL =
  'Pedido pago não pode ser cancelado por aqui. Para devolver o dinheiro, faça o reembolso no painel do Asaas; o pedido muda para Reembolsado sozinho.';
const LABEL_STATUS_REFUSAL = 'Só dá para gerar etiqueta de pedido pago ou em preparação.';

describe('PED-19: ações permitidas por status', () => {
  it.each<[OrderStatus, OrderAction[]]>([
    ['pending_payment', ['cancel']],
    ['paid', ['generateLabel', 'ship']],
    ['processing', ['generateLabel', 'ship']],
    ['shipped', ['deliver']],
    ['delivered', []],
    ['canceled', []],
    ['payment_failed', ['cancel']],
    ['refunded', []],
  ])('%s sem revisão e sem etiqueta permite %j', (status, expected) => {
    expect(availableActions(order(status))).toEqual(expected);
  });

  it('pedido pago com etiqueta não permite gerar etiqueta', () => {
    expect(availableActions(order('paid', { hasLabel: true }))).toEqual(['ship']);
  });

  it('pedido em preparação com etiqueta não permite gerar etiqueta', () => {
    expect(availableActions(order('processing', { hasLabel: true }))).toEqual(['ship']);
  });

  it('pedido que precisa de revisão ganha "Marcar como revisado" em qualquer status', () => {
    expect(availableActions(order('paid', { needsReview: true }))).toEqual(['generateLabel', 'ship', 'markReviewed']);
    expect(availableActions(order('refunded', { needsReview: true }))).toEqual(['markReviewed']);
    expect(availableActions(order('pending_payment', { needsReview: true }))).toEqual(['markReviewed', 'cancel']);
  });

  it('cancelar exige pagamento não pago ou recusado, mesmo com status aguardando pagamento', () => {
    expect(availableActions(order('pending_payment', { paymentStatus: 'paid' }))).toEqual([]);
    expect(availableActions(order('payment_failed', { paymentStatus: 'partially_refunded' }))).toEqual([]);
  });
});

describe('refusalFor', () => {
  it.each<OrderStatus>(['paid', 'processing'])('PED-19: permite marcar como enviado um pedido %s', (status) => {
    expect(refusalFor('ship', order(status))).toBeNull();
  });

  it.each<OrderStatus>(['pending_payment', 'shipped', 'delivered', 'canceled', 'payment_failed', 'refunded'])(
    'PED-23: recusa marcar como enviado um pedido %s',
    (status) => {
      expect(refusalFor('ship', order(status))).toBe(SHIP_REFUSAL);
    },
  );

  it('PED-19: permite marcar como entregue um pedido enviado', () => {
    expect(refusalFor('deliver', order('shipped'))).toBeNull();
  });

  it.each<OrderStatus>(['pending_payment', 'paid', 'processing', 'delivered', 'canceled', 'payment_failed', 'refunded'])(
    'PED-25: recusa marcar como entregue um pedido %s',
    (status) => {
      expect(refusalFor('deliver', order(status))).toBe(DELIVER_REFUSAL);
    },
  );

  it.each<OrderStatus>(['pending_payment', 'payment_failed'])('PED-19: permite cancelar um pedido %s', (status) => {
    expect(refusalFor('cancel', order(status))).toBeNull();
  });

  it.each<OrderStatus>(['paid', 'processing', 'shipped', 'delivered'])(
    'PED-27: recusa cancelar um pedido %s e manda reembolsar no Asaas',
    (status) => {
      expect(refusalFor('cancel', order(status))).toBe(PAID_CANCEL_REFUSAL);
    },
  );

  it('PED-27: recusa cancelar pedido aguardando pagamento cujo pagamento consta como pago', () => {
    expect(refusalFor('cancel', order('pending_payment', { paymentStatus: 'paid' }))).toBe(PAID_CANCEL_REFUSAL);
  });

  it('PED-28: recusa cancelar um pedido já cancelado', () => {
    expect(refusalFor('cancel', order('canceled'))).toBe('Este pedido já está cancelado.');
  });

  it('PED-29: recusa cancelar um pedido reembolsado', () => {
    expect(refusalFor('cancel', order('refunded'))).toBe('Este pedido já foi reembolsado.');
  });

  it('PED-19: permite marcar como revisado um pedido que precisa de revisão', () => {
    expect(refusalFor('markReviewed', order('delivered', { needsReview: true }))).toBeNull();
  });

  it('PED-33: recusa marcar como revisado um pedido sem revisão pendente', () => {
    expect(refusalFor('markReviewed', order('paid'))).toBe('Este pedido não está marcado para revisão.');
  });

  it.each<OrderStatus>(['paid', 'processing'])('PED-19: permite gerar etiqueta de pedido %s sem etiqueta', (status) => {
    expect(refusalFor('generateLabel', order(status))).toBeNull();
  });

  it('PED-43: recusa gerar etiqueta de pedido que já tem etiqueta', () => {
    expect(refusalFor('generateLabel', order('paid', { hasLabel: true }))).toBe('Este pedido já tem etiqueta.');
  });

  it.each<OrderStatus>(['pending_payment', 'shipped', 'delivered', 'canceled', 'payment_failed', 'refunded'])(
    'PED-44: recusa gerar etiqueta de pedido %s',
    (status) => {
      expect(refusalFor('generateLabel', order(status))).toBe(LABEL_STATUS_REFUSAL);
    },
  );
});

describe('PED-34: guarda do UPDATE condicional', () => {
  it('enviar só altera pedido pago ou em preparação', () => {
    expect(guardFor('ship')).toEqual({ statuses: ['paid', 'processing'] });
  });

  it('entregar só altera pedido enviado', () => {
    expect(guardFor('deliver')).toEqual({ statuses: ['shipped'] });
  });

  it('cancelar só altera pedido não pago, conferindo também o pagamento', () => {
    expect(guardFor('cancel')).toEqual({
      statuses: ['pending_payment', 'payment_failed'],
      paymentStatuses: ['unpaid', 'failed'],
    });
  });

  it('revisar só altera pedido que ainda precisa de revisão', () => {
    expect(guardFor('markReviewed')).toEqual({ needsReview: true });
  });

  it('gerar etiqueta só vale para pedido pago ou em preparação sem etiqueta', () => {
    expect(guardFor('generateLabel')).toEqual({ statuses: ['paid', 'processing'], withoutLabel: true });
  });
});

describe('normalizeTrackingCode', () => {
  it('PED-20: tira os espaços das pontas', () => {
    expect(normalizeTrackingCode('  BR123456789BR \t')).toEqual({ ok: true, code: 'BR123456789BR' });
  });

  it.each([undefined, null, '', '   ', 42])('PED-21: recusa código ausente ou vazio (%j)', (raw) => {
    expect(normalizeTrackingCode(raw)).toEqual({ ok: false, message: 'Informe o código de rastreio.' });
  });

  it('PED-22: aceita 64 caracteres depois de aparar', () => {
    const code = 'A'.repeat(64);
    expect(normalizeTrackingCode(`  ${code}  `)).toEqual({ ok: true, code });
  });

  it('PED-22: recusa 65 caracteres', () => {
    expect(normalizeTrackingCode('A'.repeat(65))).toEqual({
      ok: false,
      message: 'O código de rastreio pode ter no máximo 64 caracteres.',
    });
  });
});
