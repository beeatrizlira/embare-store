import { beforeEach, describe, expect, it } from 'vitest';
import { ActionNotAllowedError, InvalidOrderInputError, OrderChangedError, OrderNotFoundError } from '../domain/errors';
import type { OrderStatus, PaymentStatus } from '../domain/order-actions';
import { ChangeOrderStatus, adminDisplayName, type StatusAction } from './change-order-status';
import { FakeClock, FakeLogger, InMemoryAdminOrderRepository, RECIPIENT, type StoredOrder } from './testing/fakes';

const ACTOR = { id: 3, name: 'Beatriz Lira' };

let orders: InMemoryAdminOrderRepository;
let clock: FakeClock;
let logger: FakeLogger;
let useCase: ChangeOrderStatus;

beforeEach(() => {
  orders = new InMemoryAdminOrderRepository();
  clock = new FakeClock(new Date('2026-12-28T15:30:00.000Z'));
  logger = new FakeLogger();
  useCase = new ChangeOrderStatus({ orders, clock, logger });
});

const seed = (status: OrderStatus, paymentStatus: PaymentStatus, overrides: Partial<StoredOrder> = {}) =>
  orders.seed({ status, paymentStatus, ...overrides });

const run = (orderId: number, action: StatusAction, trackingCode?: unknown) =>
  useCase.execute({ orderId, action, trackingCode, actor: ACTOR });

describe('Marcar como enviado', () => {
  it.each<OrderStatus>(['paid', 'processing'])(
    'PED-20: pedido %s fica enviado com o código sem espaços nas pontas e o detalhe volta atualizado',
    async (status) => {
      const order = seed(status, 'paid');

      const detail = await run(order.id, 'ship', '  BR123456789BR  ');

      expect(orders.byId(order.id)).toMatchObject({ status: 'shipped', trackingCode: 'BR123456789BR' });
      expect(detail.status).toBe('shipped');
      expect(detail.shipping.trackingCode).toBe('BR123456789BR');
      expect(detail.actions).toEqual(['deliver']);
    },
  );

  it.each([undefined, '', '    '])('PED-21: código ausente ou vazio (%j) é recusado sem alterar o pedido', async (code) => {
    const order = seed('paid', 'paid');

    await expect(run(order.id, 'ship', code)).rejects.toThrow(new InvalidOrderInputError('Informe o código de rastreio.'));
    expect(orders.byId(order.id)).toMatchObject({ status: 'paid', trackingCode: null });
  });

  it('PED-22: código com mais de 64 caracteres é recusado sem alterar o pedido', async () => {
    const order = seed('paid', 'paid');

    await expect(run(order.id, 'ship', 'B'.repeat(65))).rejects.toThrow(
      new InvalidOrderInputError('O código de rastreio pode ter no máximo 64 caracteres.'),
    );
    expect(orders.byId(order.id)).toMatchObject({ status: 'paid', trackingCode: null });
  });

  it('PED-23: pedido aguardando pagamento não pode ser marcado como enviado', async () => {
    const order = seed('pending_payment', 'unpaid');

    await expect(run(order.id, 'ship', 'BR1')).rejects.toThrow(
      new ActionNotAllowedError('Só dá para marcar como enviado um pedido pago ou em preparação.'),
    );
    expect(orders.byId(order.id)).toMatchObject({ status: 'pending_payment', trackingCode: null });
  });
});

describe('Marcar como entregue', () => {
  it('PED-24: pedido enviado fica entregue', async () => {
    const order = seed('shipped', 'paid', { trackingCode: 'BR1' });

    const detail = await run(order.id, 'deliver');

    expect(orders.byId(order.id).status).toBe('delivered');
    expect(detail.status).toBe('delivered');
  });

  it('PED-25: pedido pago não pode ser marcado como entregue', async () => {
    const order = seed('paid', 'paid');

    await expect(run(order.id, 'deliver')).rejects.toThrow(
      new ActionNotAllowedError('Só dá para marcar como entregue um pedido enviado.'),
    );
    expect(orders.byId(order.id).status).toBe('paid');
  });
});

describe('Cancelar', () => {
  it.each<[OrderStatus, PaymentStatus]>([
    ['pending_payment', 'unpaid'],
    ['payment_failed', 'failed'],
  ])('PED-26: pedido %s fica cancelado com a data da ação', async (status, paymentStatus) => {
    const order = seed(status, paymentStatus, { paidAt: null });

    const detail = await run(order.id, 'cancel');

    expect(orders.byId(order.id)).toMatchObject({
      status: 'canceled',
      paymentStatus,
      canceledAt: '2026-12-28T15:30:00.000Z',
    });
    expect(detail.dates.canceledAt).toBe('2026-12-28T15:30:00.000Z');
  });

  it('PED-27: pedido pago não é cancelado e a mensagem manda reembolsar no Asaas', async () => {
    const order = seed('paid', 'paid');

    await expect(run(order.id, 'cancel')).rejects.toThrow(
      new ActionNotAllowedError(
        'Pedido pago não pode ser cancelado por aqui. Para devolver o dinheiro, faça o reembolso no painel do Asaas; o pedido muda para Reembolsado sozinho.',
      ),
    );
    expect(orders.byId(order.id)).toMatchObject({ status: 'paid', canceledAt: null });
  });

  it('PED-28: pedido cancelado responde que já está cancelado', async () => {
    const order = seed('canceled', 'unpaid');

    await expect(run(order.id, 'cancel')).rejects.toThrow(new ActionNotAllowedError('Este pedido já está cancelado.'));
  });

  it('PED-29: pedido reembolsado responde que já foi reembolsado', async () => {
    const order = seed('refunded', 'refunded');

    await expect(run(order.id, 'cancel')).rejects.toThrow(new ActionNotAllowedError('Este pedido já foi reembolsado.'));
    expect(orders.byId(order.id).status).toBe('refunded');
  });
});

describe('Marcar como revisado', () => {
  it('PED-32: limpa a revisão e grava quando e quem revisou', async () => {
    const order = seed('paid', 'paid', { needsReview: true, notes: 'Valor pago diferente do total do pedido.' });

    const detail = await run(order.id, 'markReviewed');

    expect(orders.byId(order.id)).toMatchObject({
      status: 'paid',
      needsReview: false,
      reviewedAt: '2026-12-28T15:30:00.000Z',
      reviewedBy: 'Beatriz Lira',
    });
    expect(detail.review).toMatchObject({ needed: false, reviewedAt: '2026-12-28T15:30:00.000Z', reviewedBy: 'Beatriz Lira' });
  });

  it('PED-33: pedido sem revisão pendente é recusado', async () => {
    const order = seed('paid', 'paid');

    await expect(run(order.id, 'markReviewed')).rejects.toThrow(
      new ActionNotAllowedError('Este pedido não está marcado para revisão.'),
    );
    expect(orders.byId(order.id).reviewedAt).toBeNull();
  });
});

describe('adminDisplayName', () => {
  it('PED-32: usa nome e sobrenome da admin', () => {
    expect(adminDisplayName({ id: 1, firstname: 'Beatriz', lastname: 'Lira', email: 'bia@loja.test' })).toBe('Beatriz Lira');
  });

  it('PED-32: usa só o nome quando não há sobrenome', () => {
    expect(adminDisplayName({ id: 1, firstname: 'Beatriz', lastname: null, email: 'bia@loja.test' })).toBe('Beatriz');
  });

  it('PED-32: usa o e-mail quando a admin não tem nome', () => {
    expect(adminDisplayName({ id: 1, firstname: '  ', lastname: null, email: 'bia@loja.test' })).toBe('bia@loja.test');
  });
});

describe('PED-34/PED-35: UPDATE condicional', () => {
  it('se outra aba mudou o status entre a leitura e a gravação, responde que o pedido mudou e não grava', async () => {
    const order = seed('paid', 'paid');
    orders.beforeUpdate = (stored) => {
      stored.status = 'refunded';
      stored.paymentStatus = 'refunded';
    };

    await expect(run(order.id, 'ship', 'BR1')).rejects.toThrow(
      new OrderChangedError(),
    );
    await expect(run(order.id, 'ship', 'BR1')).rejects.toThrow(
      'Só dá para marcar como enviado um pedido pago ou em preparação.',
    );
    expect(orders.byId(order.id)).toMatchObject({ status: 'refunded', trackingCode: null });
  });

  it('a mensagem de pedido alterado é a de PED-35', () => {
    expect(new OrderChangedError().publicMessage).toBe(
      'O pedido foi alterado enquanto você olhava. Recarregue a página e confira.',
    );
  });

  it('o cancelamento não grava se o pagamento foi confirmado no meio do caminho', async () => {
    const order = seed('pending_payment', 'unpaid', { paidAt: null });
    orders.beforeUpdate = (stored) => {
      stored.paymentStatus = 'paid';
    };

    await expect(run(order.id, 'cancel')).rejects.toThrow(new OrderChangedError());
    expect(orders.byId(order.id)).toMatchObject({ status: 'pending_payment', canceledAt: null });
  });

  it('a revisão não grava se outra aba já marcou como revisado', async () => {
    const order = seed('paid', 'paid', { needsReview: true });
    orders.beforeUpdate = (stored) => {
      stored.needsReview = false;
    };

    await expect(run(order.id, 'markReviewed')).rejects.toThrow(new OrderChangedError());
    expect(orders.byId(order.id).reviewedBy).toBeNull();
  });
});

describe('pedido inexistente', () => {
  it('PED-14: responde "Pedido não encontrado."', async () => {
    await expect(run(404, 'deliver')).rejects.toThrow(new OrderNotFoundError());
  });
});

describe('PED-59: log das ações', () => {
  it('registra id do pedido, ação e id da admin, sem dados da cliente', async () => {
    const order = seed('paid', 'paid');

    await run(order.id, 'ship', 'BR123456789BR');

    expect(logger.infos).toHaveLength(1);
    expect(logger.infos[0]).toContain(`pedido ${order.id}`);
    expect(logger.infos[0]).toContain('ship');
    expect(logger.infos[0]).toContain(`admin ${ACTOR.id}`);
    const text = logger.allText();
    for (const personal of [RECIPIENT.name, RECIPIENT.email, RECIPIENT.cpf, RECIPIENT.phone, RECIPIENT.street, RECIPIENT.zipcode]) {
      expect(text).not.toContain(personal);
    }
  });

  it('não registra ação recusada como feita', async () => {
    const order = seed('pending_payment', 'unpaid');

    await expect(run(order.id, 'deliver')).rejects.toThrow(ActionNotAllowedError);
    expect(logger.infos).toEqual([]);
  });
});
