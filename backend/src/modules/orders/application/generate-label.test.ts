import { beforeEach, describe, expect, it } from 'vitest';
import {
  ActionNotAllowedError,
  LabelCanceledError,
  LabelDataMissingError,
  LabelFailedError,
  LabelInProgressError,
  OrderNotFoundError,
  type LabelStage,
} from '../domain/errors';
import { GenerateLabel } from './generate-label';
import {
  FakeClock,
  FakeLabelProvider,
  FakeLogger,
  InMemoryAdminOrderRepository,
  RECIPIENT,
  type StoredOrder,
} from './testing/fakes';

let orders: InMemoryAdminOrderRepository;
let labels: FakeLabelProvider;
let clock: FakeClock;
let logger: FakeLogger;
let useCase: GenerateLabel;

beforeEach(() => {
  orders = new InMemoryAdminOrderRepository();
  labels = new FakeLabelProvider();
  clock = new FakeClock(new Date('2026-12-28T12:00:00.000Z'));
  logger = new FakeLogger();
  useCase = new GenerateLabel({ orders, labels, clock, logger });
});

const paidOrder = (overrides: Partial<StoredOrder> = {}) => orders.seed({ status: 'paid', paymentStatus: 'paid', ...overrides });

const existingCart = (state: { purchased: boolean; generated: boolean; canceled?: boolean }) => {
  const id = 'cart-existente';
  labels.carts.set(id, { id, canceled: false, ...state });
  return id;
};

describe('PED-37: primeira geração', () => {
  it('cria o carrinho, compra, gera, imprime e grava carrinho e link', async () => {
    const order = paidOrder();

    const detail = await useCase.execute(order.id);

    expect(labels.stages()).toEqual(['createCart', 'purchase', 'generate', 'print']);
    expect(orders.byId(order.id)).toMatchObject({
      cartId: 'cart-1',
      labelUrl: 'https://melhorenvio.test/etiquetas/cart-1.pdf',
    });
    expect(detail.shipping.labelUrl).toBe('https://melhorenvio.test/etiquetas/cart-1.pdf');
    expect(detail.actions).toEqual(['ship']);
  });

  it('envia ao Melhor Envio o serviço, o destinatário e os itens do pedido', async () => {
    const order = paidOrder({ shippingServiceId: 2 });

    await useCase.execute(order.id);

    expect(labels.calls[0].order).toEqual({
      orderId: order.id,
      orderNumber: order.orderNumber,
      serviceId: 2,
      recipient: RECIPIENT,
      items: [{ productId: 10, quantity: 2, unitPrice: 100 }],
    });
  });

  it('pedido em preparação também pode gerar etiqueta', async () => {
    const order = orders.seed({ status: 'processing', paymentStatus: 'paid' });

    await useCase.execute(order.id);

    expect(orders.byId(order.id).labelUrl).toBe('https://melhorenvio.test/etiquetas/cart-1.pdf');
  });

  it.each([null, '', 'gerando'])('carrinho gravado como %j conta como sem carrinho', async (cartId) => {
    const order = paidOrder({ cartId });

    await useCase.execute(order.id);

    expect(labels.stages()).toEqual(['createCart', 'purchase', 'generate', 'print']);
  });
});

describe('retomar de onde parou', () => {
  it('PED-38: carrinho não pago compra, gera e imprime sem criar outro', async () => {
    const cartId = existingCart({ purchased: false, generated: false });
    const order = paidOrder({ cartId });

    await useCase.execute(order.id);

    expect(labels.stages()).toEqual(['findCart', 'purchase', 'generate', 'print']);
    expect(orders.byId(order.id)).toMatchObject({ cartId, labelUrl: `https://melhorenvio.test/etiquetas/${cartId}.pdf` });
  });

  it('PED-39: carrinho pago e não gerado gera e imprime sem comprar', async () => {
    const order = paidOrder({ cartId: existingCart({ purchased: true, generated: false }) });

    await useCase.execute(order.id);

    expect(labels.stages()).toEqual(['findCart', 'generate', 'print']);
  });

  it('PED-40: etiqueta gerada só imprime', async () => {
    const order = paidOrder({ cartId: existingCart({ purchased: true, generated: true }) });

    await useCase.execute(order.id);

    expect(labels.stages()).toEqual(['findCart', 'print']);
    expect(orders.byId(order.id).labelUrl).toBe('https://melhorenvio.test/etiquetas/cart-existente.pdf');
  });

  it('PED-41: carrinho que o Melhor Envio não conhece vira um carrinho novo', async () => {
    const order = paidOrder({ cartId: 'cart-apagado' });

    await useCase.execute(order.id);

    expect(labels.stages()).toEqual(['findCart', 'createCart', 'purchase', 'generate', 'print']);
    expect(orders.byId(order.id).cartId).toBe('cart-1');
  });

  it('PED-42: carrinho cancelado responde a mensagem e não compra', async () => {
    const order = paidOrder({ cartId: existingCart({ purchased: true, generated: true, canceled: true }) });

    await expect(useCase.execute(order.id)).rejects.toThrow(
      new LabelCanceledError(),
    );
    expect(new LabelCanceledError().publicMessage).toBe(
      'A etiqueta deste pedido foi cancelada no Melhor Envio. Gere uma nova pelo painel do Melhor Envio.',
    );
    expect(labels.stages()).toEqual(['findCart']);
    expect(orders.byId(order.id).labelUrl).toBeNull();
  });

  it('PED-38: usa o carrinho gravado depois de pegar a trava, não o lido antes', async () => {
    const order = paidOrder({ cartId: null });
    const cartId = existingCart({ purchased: true, generated: false });
    orders.onClaim = (stored) => {
      stored.cartId = cartId;
    };

    await useCase.execute(order.id);

    expect(labels.stages()).toEqual(['findCart', 'generate', 'print']);
  });

  it('falha na geração e nova tentativa fazem uma única compra', async () => {
    const order = paidOrder();
    labels.failOn('generate');
    await expect(useCase.execute(order.id)).rejects.toThrow(LabelFailedError);

    labels.failures.clear();
    await useCase.execute(order.id);

    expect(labels.stages().filter((stage) => stage === 'purchase')).toHaveLength(1);
    expect(orders.byId(order.id).labelUrl).toBe('https://melhorenvio.test/etiquetas/cart-1.pdf');
  });
});

describe('recusas', () => {
  it('PED-43: pedido com etiqueta é recusado sem chamar o Melhor Envio nem pegar a trava', async () => {
    const order = paidOrder({ labelUrl: 'https://melhorenvio.test/etiqueta.pdf' });

    await expect(useCase.execute(order.id)).rejects.toThrow(new ActionNotAllowedError('Este pedido já tem etiqueta.'));
    expect(labels.calls).toEqual([]);
    expect(orders.claims).toEqual([]);
  });

  it.each(['pending_payment', 'shipped', 'delivered', 'canceled', 'payment_failed', 'refunded'] as const)(
    'PED-44: pedido %s é recusado sem chamar o Melhor Envio',
    async (status) => {
      const order = orders.seed({ status });

      await expect(useCase.execute(order.id)).rejects.toThrow(
        new ActionNotAllowedError('Só dá para gerar etiqueta de pedido pago ou em preparação.'),
      );
      expect(labels.calls).toEqual([]);
      expect(orders.claims).toEqual([]);
    },
  );

  it('PED-14: pedido inexistente', async () => {
    await expect(useCase.execute(404)).rejects.toThrow(new OrderNotFoundError());
  });

  it.each<[string, Partial<StoredOrder>]>([
    ['sem serviço de frete', { shippingServiceId: null }],
    ['sem destinatário', { recipient: null }],
    ['sem itens', { items: [] }],
    ['com item sem produto', { items: [{ productId: null, productName: 'Anel', variantDescription: null, quantity: 1, unitPrice: 10, lineTotal: 10 }] }],
  ])('PED-52: pedido %s responde que faltam dados, sem pegar a trava', async (_name, overrides) => {
    const order = paidOrder(overrides);

    await expect(useCase.execute(order.id)).rejects.toThrow(new LabelDataMissingError());
    expect(new LabelDataMissingError().publicMessage).toBe(
      'Faltam dados do frete, do endereço ou dos produtos (peso e medidas) para gerar a etiqueta.',
    );
    expect(labels.calls).toEqual([]);
    expect(orders.claims).toEqual([]);
  });

  it('PED-52: produto sem peso e medidas responde que faltam dados, sem comprar, e libera a trava', async () => {
    const order = paidOrder();
    labels.incompleteProducts = true;

    await expect(useCase.execute(order.id)).rejects.toThrow(new LabelDataMissingError());
    expect(labels.stages()).toEqual(['createCart']);
    expect(orders.byId(order.id).labelLockAt).toBeNull();
  });
});

describe('trava', () => {
  it('PED-45: com outra geração em andamento há menos de 5 minutos, recusa sem chamar o Melhor Envio', async () => {
    const order = paidOrder({ labelLockAt: new Date('2026-12-28T11:56:00.000Z') });

    await expect(useCase.execute(order.id)).rejects.toThrow(new LabelInProgressError());
    expect(new LabelInProgressError().publicMessage).toBe(
      'A etiqueta já está sendo gerada. Aguarde um minuto e recarregue a página.',
    );
    expect(labels.calls).toEqual([]);
    expect(orders.byId(order.id).labelLockAt?.toISOString()).toBe('2026-12-28T11:56:00.000Z');
  });

  it('PED-46: pede a trava considerando velha a de 5 minutos atrás e assume trava velha', async () => {
    const order = paidOrder({ labelLockAt: new Date('2026-12-28T11:55:00.000Z') });

    await useCase.execute(order.id);

    expect(orders.claims).toEqual([
      { now: new Date('2026-12-28T12:00:00.000Z'), staleBefore: new Date('2026-12-28T11:55:00.000Z') },
    ]);
    expect(orders.byId(order.id).labelUrl).not.toBeNull();
  });

  it('PED-47: libera a trava depois do sucesso', async () => {
    const order = paidOrder();

    await useCase.execute(order.id);

    expect(orders.byId(order.id).labelLockAt).toBeNull();
  });

  it('PED-46/PED-47: não solta a trava que outra geração assumiu depois que a desta venceu', async () => {
    const order = paidOrder();
    const takenOver = new Date('2026-12-28T12:06:00.000Z');
    const purchase = labels.purchase.bind(labels);
    labels.purchase = async (cartId: string) => {
      orders.byId(order.id).labelLockAt = takenOver;
      return purchase(cartId);
    };

    await useCase.execute(order.id);

    expect(orders.byId(order.id).labelLockAt?.toISOString()).toBe(takenOver.toISOString());
  });

  it.each<LabelStage>(['createCart', 'purchase', 'generate', 'print'])('PED-47: libera a trava depois de falhar em %s', async (stage) => {
    const order = paidOrder();
    labels.failOn(stage);

    await expect(useCase.execute(order.id)).rejects.toThrow(LabelFailedError);
    expect(orders.byId(order.id).labelLockAt).toBeNull();
  });
});

describe('falhas do Melhor Envio', () => {
  it('PED-48: falha ao criar o carrinho', async () => {
    const order = paidOrder();
    labels.failOn('createCart');

    await expect(useCase.execute(order.id)).rejects.toThrow(
      'Não foi possível criar o envio no Melhor Envio. Tente de novo em alguns minutos.',
    );
    expect(orders.byId(order.id).cartId).toBeNull();
  });

  it('PED-49: falha ao consultar o carrinho não compra', async () => {
    const order = paidOrder({ cartId: existingCart({ purchased: false, generated: false }) });
    labels.failOn('findCart', 500);

    await expect(useCase.execute(order.id)).rejects.toThrow(
      'Não foi possível conferir a etiqueta no Melhor Envio. Tente de novo em alguns minutos.',
    );
    expect(labels.stages()).toEqual(['findCart']);
  });

  it('PED-50: falha na compra mantém o carrinho gravado', async () => {
    const order = paidOrder();
    labels.failOn('purchase', 422);

    await expect(useCase.execute(order.id)).rejects.toThrow(
      'O Melhor Envio não concluiu a compra da etiqueta. Confira o saldo da carteira no Melhor Envio e tente de novo.',
    );
    expect(orders.byId(order.id)).toMatchObject({ cartId: 'cart-1', labelUrl: null });
  });

  it.each<LabelStage>(['generate', 'print'])('PED-51: falha em %s avisa que a etiqueta não será comprada de novo', async (stage) => {
    const order = paidOrder();
    labels.failOn(stage);

    await expect(useCase.execute(order.id)).rejects.toThrow(
      'A etiqueta já foi comprada, mas o Melhor Envio não liberou o arquivo. Tente de novo em alguns minutos; ela não será comprada outra vez.',
    );
    expect(orders.byId(order.id)).toMatchObject({ cartId: 'cart-1', labelUrl: null });
  });

  it('erro que não é do Melhor Envio sobe sem virar mensagem de etapa e libera a trava', async () => {
    const order = paidOrder();
    labels.purchase = async () => {
      throw new TypeError('falha inesperada');
    };

    await expect(useCase.execute(order.id)).rejects.toThrow(TypeError);
    expect(orders.byId(order.id).labelLockAt).toBeNull();
  });
});

describe('PED-60: log da falha', () => {
  it('registra id do pedido, etapa e status HTTP, sem dados da cliente', async () => {
    const order = paidOrder();
    labels.failOn('generate', 503);

    await expect(useCase.execute(order.id)).rejects.toThrow(LabelFailedError);

    expect(logger.errors).toHaveLength(1);
    const message = logger.errors[0].message;
    expect(message).toContain(`pedido ${order.id}`);
    expect(message).toContain('generate');
    expect(message).toContain('503');
    const text = logger.allText();
    for (const personal of [RECIPIENT.name, RECIPIENT.email, RECIPIENT.cpf, RECIPIENT.phone, RECIPIENT.street, RECIPIENT.zipcode, RECIPIENT.city]) {
      expect(text).not.toContain(personal);
    }
  });
});

describe('PED-59: log do sucesso', () => {
  it('registra id do pedido, ação e id da admin, sem dados da cliente nem da admin', async () => {
    const order = paidOrder();

    await useCase.execute(order.id, { id: 7, name: 'Beatriz Lira' });

    expect(logger.infos).toEqual([`[pedidos-admin] pedido ${order.id}: generateLabel por admin 7`]);
    expect(logger.allText()).not.toContain('Beatriz Lira');
  });

  it('sem admin, registra que foi automática', async () => {
    const order = paidOrder();

    await useCase.execute(order.id);

    expect(logger.infos).toEqual([`[pedidos-admin] pedido ${order.id}: generateLabel automática`]);
  });

  it('não registra sucesso quando falha', async () => {
    const order = paidOrder();
    labels.failOn('purchase', 422);

    await expect(useCase.execute(order.id, { id: 7, name: 'Beatriz Lira' })).rejects.toThrow(LabelFailedError);

    expect(logger.infos).toEqual([]);
  });
});
