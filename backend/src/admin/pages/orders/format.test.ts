import { describe, expect, it } from 'vitest';
import {
  EMPTY_LIST_MESSAGE,
  FALLBACK_ERROR,
  REVIEW_BADGE,
  customerNameOf,
  refundHintFor,
  reviewReasonOf,
  errorMessageOf,
  formatCurrency,
  formatDateTime,
  formatDeadline,
  isPaidStatus,
  paymentMethodLabel,
  paymentStatusLabel,
  STATUS_OPTIONS,
  statusLabel,
} from './format';

describe('PED-09: rótulos de status', () => {
  it.each([
    ['pending_payment', 'Aguardando pagamento'],
    ['paid', 'Pago'],
    ['processing', 'Em preparação'],
    ['shipped', 'Enviado'],
    ['delivered', 'Entregue'],
    ['canceled', 'Cancelado'],
    ['payment_failed', 'Pagamento recusado'],
    ['refunded', 'Reembolsado'],
  ])('%s → %s', (status, label) => {
    expect(statusLabel(status)).toBe(label);
  });

  it('as opções do filtro trazem os 8 status com os rótulos, na ordem do ciclo do pedido', () => {
    expect(STATUS_OPTIONS.map((option) => option.value)).toEqual([
      'pending_payment',
      'paid',
      'processing',
      'shipped',
      'delivered',
      'canceled',
      'payment_failed',
      'refunded',
    ]);
    expect(STATUS_OPTIONS[0].label).toBe('Aguardando pagamento');
  });

  it('status desconhecido aparece como veio', () => {
    expect(statusLabel('novo_status')).toBe('novo_status');
  });

  it('isPaidStatus vale só para pago, em preparação, enviado e entregue', () => {
    expect(['paid', 'processing', 'shipped', 'delivered'].every((status) => isPaidStatus(status as any))).toBe(true);
    expect(['pending_payment', 'canceled', 'payment_failed', 'refunded'].some((status) => isPaidStatus(status as any))).toBe(false);
  });
});

describe('PED-10: forma e status do pagamento', () => {
  it('Pix e Cartão de crédito', () => {
    expect(paymentMethodLabel('pix')).toBe('Pix');
    expect(paymentMethodLabel('card')).toBe('Cartão de crédito');
    expect(paymentMethodLabel(null)).toBe('—');
  });

  it('status do pagamento em português', () => {
    expect(paymentStatusLabel('unpaid')).toBe('Não pago');
    expect(paymentStatusLabel('paid')).toBe('Pago');
    expect(paymentStatusLabel('failed')).toBe('Recusado');
    expect(paymentStatusLabel('refunded')).toBe('Reembolsado');
    expect(paymentStatusLabel('partially_refunded')).toBe('Reembolsado em parte');
  });
});

describe('PED-10: valores', () => {
  it.each([
    [1234.56, 'R$ 1.234,56'],
    [0, 'R$ 0,00'],
    [9, 'R$ 9,00'],
    [1000000, 'R$ 1.000.000,00'],
  ])('%s → %s', (value, text) => {
    expect(formatCurrency(value)).toBe(text);
  });
});

describe('PED-10: datas no horário de Brasília', () => {
  it('converte de UTC para Brasília no formato dd/mm/aaaa hh:mm', () => {
    expect(formatDateTime('2026-12-28T12:05:00.000Z')).toBe('28/12/2026 09:05');
  });

  it('virada do dia em UTC ainda é o dia anterior em Brasília', () => {
    expect(formatDateTime('2027-01-01T02:30:00.000Z')).toBe('31/12/2026 23:30');
  });

  it('meia-noite aparece como 00:00', () => {
    expect(formatDateTime('2026-06-10T03:00:00.000Z')).toBe('10/06/2026 00:00');
  });

  it('sem data ou data inválida mostra um traço', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('não é data')).toBe('—');
  });
});

describe('prazo', () => {
  it('em dias úteis', () => {
    expect(formatDeadline(5)).toBe('5 dias úteis');
    expect(formatDeadline(1)).toBe('1 dia útil');
    expect(formatDeadline(null)).toBe('—');
  });
});

describe('PED-64: mensagem de erro', () => {
  it('usa a mensagem do backend', () => {
    const error = { response: { data: { error: { status: 409, message: 'Este pedido já está cancelado.' } } } };
    expect(errorMessageOf(error)).toBe('Este pedido já está cancelado.');
  });

  it.each([
    ['sem resposta', new Error('Failed to fetch')],
    ['resposta sem mensagem', { response: { data: { error: { status: 500 } } } }],
    ['mensagem vazia', { response: { data: { error: { message: '  ' } } } }],
    ['nulo', null],
  ])('%s → mensagem padrão', (_name, error) => {
    expect(errorMessageOf(error)).toBe(FALLBACK_ERROR);
    expect(FALLBACK_ERROR).toBe('Algo deu errado. Tente de novo.');
  });
});

describe('textos da lista', () => {
  it('PED-66: lista vazia', () => {
    expect(EMPTY_LIST_MESSAGE).toBe('Nenhum pedido encontrado.');
  });

  it('PED-11: selo de revisão', () => {
    expect(REVIEW_BADGE).toBe('Precisa de revisão');
  });

  it('PED-67: sem nome da cliente nem do destinatário mostra um traço', () => {
    expect(customerNameOf('Joana Prado')).toBe('Joana Prado');
    expect(customerNameOf(null)).toBe('—');
    expect(customerNameOf('   ')).toBe('—');
  });
});

describe('textos do detalhe', () => {
  it('PED-16: aviso de revisão mostra a nota, ou "Motivo não informado." sem nota', () => {
    expect(reviewReasonOf('Valor pago diferente do total.')).toBe('Valor pago diferente do total.');
    expect(reviewReasonOf(null)).toBe('Motivo não informado.');
    expect(reviewReasonOf('  ')).toBe('Motivo não informado.');
  });

  it('PED-16: data gravada no início da nota aparece no horário de Brasília, linha a linha', () => {
    expect(
      reviewReasonOf(
        '[2026-12-22T20:57:06.287Z] Valor pago diferente do total do pedido.\n[2026-12-23T02:10:00.000Z] Estoque insuficiente.',
      ),
    ).toBe('22/12/2026 17:57 · Valor pago diferente do total do pedido.\n22/12/2026 23:10 · Estoque insuficiente.');
  });

  it('PED-16: linha sem data ou com data inválida fica como foi gravada', () => {
    expect(reviewReasonOf('Conferir com a cliente.\n[ontem] Ligar.')).toBe('Conferir com a cliente.\n[ontem] Ligar.');
  });

  it.each(['paid', 'processing', 'shipped', 'delivered'] as const)('PED-30: pedido %s mostra o texto do reembolso no Asaas', (status) => {
    expect(refundHintFor(status)).toBe(
      'Para cancelar um pedido pago, faça o reembolso no painel do Asaas. O pedido muda para Reembolsado sozinho.',
    );
  });

  it.each(['pending_payment', 'canceled', 'payment_failed', 'refunded'] as const)('PED-30: pedido %s não mostra o texto do reembolso', (status) => {
    expect(refundHintFor(status)).toBeNull();
  });
});
