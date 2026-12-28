import {
  ActionNotAllowedError,
  LabelCanceledError,
  LabelDataMissingError,
  LabelFailedError,
  LabelInProgressError,
  OrderNotFoundError,
  type LabelStage,
} from '../domain/errors';
import { existingCartId, lockStaleBefore, planLabel } from '../domain/label-plan';
import { refusalFor } from '../domain/order-actions';
import { toOrderDetail, type OrderDetail } from './get-order-detail';
import {
  LabelProductsIncompleteError,
  LabelProviderError,
  type AdminActor,
  type AdminOrderRepository,
  type Clock,
  type LabelOrder,
  type LabelProvider,
  type Logger,
  type OrderRecord,
} from './ports';

export interface GenerateLabelDeps {
  orders: AdminOrderRepository;
  labels: LabelProvider;
  clock: Clock;
  logger: Logger;
}

function toLabelOrder(record: OrderRecord): LabelOrder | null {
  const recipient = record.recipient;
  if (!record.shippingServiceId || !recipient || typeof recipient !== 'object') return null;
  if (record.items.length === 0 || record.items.some((item) => !item.productId)) return null;
  return {
    orderId: record.id,
    orderNumber: record.orderNumber,
    serviceId: record.shippingServiceId,
    recipient: recipient as Record<string, unknown>,
    items: record.items.map((item) => ({
      productId: Number(item.productId),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
  };
}

export class GenerateLabel {
  constructor(private readonly deps: GenerateLabelDeps) {}

  async execute(orderId: number, actor?: AdminActor): Promise<OrderDetail> {
    const { orders, clock, logger } = this.deps;
    const record = await this.load(orderId);

    const refusal = refusalFor('generateLabel', {
      status: record.status,
      paymentStatus: record.paymentStatus,
      needsReview: record.needsReview,
      hasLabel: Boolean(record.labelUrl),
    });
    if (refusal) throw new ActionNotAllowedError(refusal);
    if (!toLabelOrder(record)) throw new LabelDataMissingError();

    const now = clock.now();
    if (!(await orders.claimLabel(record.id, now, lockStaleBefore(now)))) {
      throw new LabelInProgressError();
    }

    try {
      await this.generate(await this.load(record.id));
    } finally {
      await orders.releaseLabel(record.id, now);
    }

    logger.info(
      `[pedidos-admin] pedido ${record.id}: generateLabel ${actor ? `por admin ${actor.id}` : 'automática'}`,
    );
    return toOrderDetail(await this.load(record.id));
  }

  private async generate(record: OrderRecord): Promise<void> {
    const { orders, labels } = this.deps;
    const labelOrder = toLabelOrder(record);
    if (!labelOrder) throw new LabelDataMissingError();

    let cartId = existingCartId(record.cartId);
    const remote = cartId ? await this.step(record.id, 'findCart', () => labels.findCart(cartId as string)) : null;
    const plan = planLabel(remote);
    if ('blocked' in plan) throw new LabelCanceledError();

    for (const step of plan.steps) {
      switch (step) {
        case 'createCart':
          cartId = await this.step(record.id, step, () => labels.createCart(labelOrder));
          await orders.saveLabelCart(record.id, cartId);
          break;
        case 'purchase':
          await this.step(record.id, step, () => labels.purchase(cartId as string));
          break;
        case 'generate':
          await this.step(record.id, step, () => labels.generate(cartId as string));
          break;
        case 'print': {
          const url = await this.step(record.id, step, () => labels.print(cartId as string));
          await orders.saveLabelUrl(record.id, url);
          break;
        }
      }
    }
  }

  private async step<T>(orderId: number, stage: LabelStage, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof LabelProductsIncompleteError) throw new LabelDataMissingError();
      if (!(error instanceof LabelProviderError)) throw error;
      this.deps.logger.error(
        `[pedidos-admin] etiqueta do pedido ${orderId} falhou na etapa ${stage} (Melhor Envio HTTP ${error.httpStatus ?? 'sem resposta'})`,
      );
      throw new LabelFailedError(stage);
    }
  }

  private async load(orderId: number): Promise<OrderRecord> {
    const record = await this.deps.orders.findById(orderId);
    if (!record) throw new OrderNotFoundError();
    return record;
  }
}
