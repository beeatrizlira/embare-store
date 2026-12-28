import { describe, expect, it } from 'vitest';
import { formatOrderDate, orderPath, statusLabel } from './orders';

describe('statusLabel', () => {
  it.each([
    ['pending_payment', 'Aguardando pagamento'],
    ['paid', 'Pago'],
    ['processing', 'Em preparação'],
    ['shipped', 'Enviado'],
    ['delivered', 'Entregue'],
    ['canceled', 'Cancelado'],
    ['payment_failed', 'Pagamento recusado'],
    ['refunded', 'Reembolsado'],
  ])('%s → rótulo do admin "%s"', (status, label) => {
    expect(statusLabel(status)).toBe(label);
  });
});

describe('formatOrderDate', () => {
  it('formata a data como dd/mm/aaaa', () => {
    expect(formatOrderDate('2026-03-05T15:00:00.000Z')).toBe('05/03/2026');
  });
});

describe('orderPath', () => {
  it('leva ao detalhe pelo número do pedido', () => {
    expect(orderPath('EMB-0042')).toBe('/minha-conta/pedidos/EMB-0042');
  });
});
