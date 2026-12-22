import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Money } from './money';
import { reconcilePayment, type NoticeSignal, type PaymentSnapshot } from './payment-reconciliation';

const snapshot = (capturedCents: number, refundedCents: number): PaymentSnapshot => ({
  captured: Money.fromCents(capturedCents),
  refunded: Money.fromCents(refundedCents),
});

const SIGNALS: NoticeSignal[] = ['paid', 'closed', 'refund'];

describe('reconcilePayment', () => {
  it.each(SIGNALS)('ASA-27: estorno igual ao cobrado vira refunded (sinal %s)', (signal) => {
    expect(reconcilePayment(snapshot(17_014, 17_014), signal)).toBe('refunded');
  });

  it('ASA-27: estorno maior que o cobrado vira refunded', () => {
    expect(reconcilePayment(snapshot(17_014, 17_015), 'refund')).toBe('refunded');
  });

  it.each(SIGNALS)('ASA-28: estorno menor que o cobrado vira partially_refunded (sinal %s)', (signal) => {
    expect(reconcilePayment(snapshot(17_014, 2_000), signal)).toBe('partially_refunded');
  });

  it.each(SIGNALS)('ASA-13: cobrado sem estorno vira paid (sinal %s)', (signal) => {
    expect(reconcilePayment(snapshot(17_014, 0), signal)).toBe('paid');
  });

  it('ASA-29: expiração com cobrança confirmada continua paid', () => {
    expect(reconcilePayment(snapshot(5_000, 0), 'closed')).toBe('paid');
  });

  it('ASA-30: Pix pago depois do checkout fechado vira paid', () => {
    expect(reconcilePayment(snapshot(9_085, 0), 'paid')).toBe('paid');
  });

  it('ASA-05/ASA-06: nada cobrado com sinal closed vira expired', () => {
    expect(reconcilePayment(snapshot(0, 0), 'closed')).toBe('expired');
  });

  it('ASA-14: aviso de pago sem cobrança confirmada vira ignored', () => {
    expect(reconcilePayment(snapshot(0, 0), 'paid')).toBe('ignored');
  });

  it('ASA-14: aviso de estorno sem nada cobrado nem estornado vira ignored', () => {
    expect(reconcilePayment(snapshot(0, 0), 'refund')).toBe('ignored');
  });

  it('AD-002: o domínio não importa Strapi, fetch, process.env nem relógio', () => {
    const source = readFileSync(join(__dirname, 'payment-reconciliation.ts'), 'utf8');
    const imports = [...source.matchAll(/from '([^']+)'/g)].map((match) => match[1]);

    expect(imports.every((path) => path.startsWith('./'))).toBe(true);
    expect(source).not.toMatch(/strapi|fetch\(|process\.env|new Date|Date\.now/i);
  });
});
