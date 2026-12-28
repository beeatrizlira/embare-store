import { describe, expect, it } from 'vitest';
import { existingCartId, lockStaleBefore, planLabel } from './label-plan';

describe('existingCartId', () => {
  it.each([null, '', '   ', 'gerando'])('PED-37: %j não conta como carrinho', (stored) => {
    expect(existingCartId(stored)).toBeNull();
  });

  it('PED-38: um id gravado conta como carrinho', () => {
    expect(existingCartId('9a1b2c3d-0000-4000-8000-000000000001')).toBe('9a1b2c3d-0000-4000-8000-000000000001');
  });
});

describe('planLabel', () => {
  it('PED-37/PED-41: sem carrinho no Melhor Envio, faz todos os passos', () => {
    expect(planLabel(null)).toEqual({ steps: ['createCart', 'purchase', 'generate', 'print'] });
  });

  it('PED-38: carrinho não pago compra, gera e imprime sem criar outro', () => {
    expect(planLabel({ purchased: false, generated: false, canceled: false })).toEqual({
      steps: ['purchase', 'generate', 'print'],
    });
  });

  it('PED-39: carrinho pago e não gerado só gera e imprime', () => {
    expect(planLabel({ purchased: true, generated: false, canceled: false })).toEqual({ steps: ['generate', 'print'] });
  });

  it('PED-40: etiqueta gerada só imprime', () => {
    expect(planLabel({ purchased: true, generated: true, canceled: false })).toEqual({ steps: ['print'] });
  });

  it('PED-42: carrinho cancelado ou expirado bloqueia, mesmo se tinha sido pago', () => {
    expect(planLabel({ purchased: true, generated: true, canceled: true })).toEqual({ blocked: 'canceled' });
    expect(planLabel({ purchased: false, generated: false, canceled: true })).toEqual({ blocked: 'canceled' });
  });
});

describe('PED-46: expiração da trava', () => {
  it('considera velha a trava de 5 minutos atrás ou mais', () => {
    const now = new Date('2026-12-28T12:00:00.000Z');
    expect(lockStaleBefore(now).toISOString()).toBe('2026-12-28T11:55:00.000Z');
  });
});
