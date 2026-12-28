import type { Core } from '@strapi/strapi';
import type { LabelStage } from '../../domain/errors';
import type { RemoteLabelState } from '../../domain/label-plan';
import {
  LabelProductsIncompleteError,
  LabelProviderError,
  type LabelOrder,
  type LabelProvider,
} from '../../application/ports';
import {
  addToCart,
  findShipmentOrder,
  generateLabel,
  printLabel,
  purchaseLabel,
  type RecipientAddress,
  type ShippingProduct,
} from '../../../../services/melhorEnvio';

const HTTP_STATUS_IN_MESSAGE = /^Melhor Envio \[(\d+)\]/;
const PURCHASED_STATUSES = ['released', 'generated', 'posted', 'delivered'];
const GENERATED_STATUSES = ['generated', 'posted', 'delivered'];
const CANCELED_STATUSES = ['canceled', 'expired'];

interface ShippingService {
  productsForLabel(items: LabelOrder['items']): Promise<ShippingProduct[]>;
}

function toProviderError(stage: LabelStage, error: unknown): LabelProviderError {
  const match = error instanceof Error ? HTTP_STATUS_IN_MESSAGE.exec(error.message) : null;
  return new LabelProviderError(stage, match ? Number(match[1]) : null);
}

async function call<T>(stage: LabelStage, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw toProviderError(stage, error);
  }
}

export class MelhorEnvioLabelProvider implements LabelProvider {
  constructor(private readonly strapi: Core.Strapi) {}

  private get shipping(): ShippingService {
    return this.strapi.service('api::shipping.shipping' as any) as unknown as ShippingService;
  }

  async createCart(order: LabelOrder): Promise<string> {
    let products: ShippingProduct[];
    try {
      products = await this.shipping.productsForLabel(order.items);
    } catch (error) {
      if (error instanceof Error && error.name === 'ApplicationError') throw new LabelProductsIncompleteError();
      throw error;
    }

    return call('createCart', () =>
      addToCart({
        orderId: order.orderNumber,
        serviceId: order.serviceId,
        toAddress: order.recipient as unknown as RecipientAddress,
        products,
      }),
    );
  }

  async findCart(cartId: string): Promise<RemoteLabelState | null> {
    const order = await call('findCart', () => findShipmentOrder(cartId));
    if (!order) return null;
    const status = order.status ?? '';
    return {
      purchased: Boolean(order.paid_at) || PURCHASED_STATUSES.includes(status),
      generated: Boolean(order.generated_at) || GENERATED_STATUSES.includes(status),
      canceled: Boolean(order.canceled_at || order.expired_at) || CANCELED_STATUSES.includes(status),
    };
  }

  async purchase(cartId: string): Promise<void> {
    await call('purchase', () => purchaseLabel(cartId));
  }

  async generate(cartId: string): Promise<void> {
    await call('generate', () => generateLabel(cartId));
  }

  async print(cartId: string): Promise<string> {
    return call('print', () => printLabel(cartId));
  }
}
