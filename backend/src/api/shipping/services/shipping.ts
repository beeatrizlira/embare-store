import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { normalizeCartItems } from '../../../utils/cart';
import {
  addToCart,
  calculateShipping,
  generateLabel,
  printLabel,
  purchaseLabel,
  type RecipientAddress,
  type ShippingOption,
  type ShippingProduct,
} from '../../../services/melhorEnvio';

const { ApplicationError } = errors;

const ORDER_UID = 'api::pedido.pedido';
const LABEL_IN_PROGRESS = 'gerando';

type PackageItem = {
  productId: number;
  quantity: number;
  unitPrice?: number;
};

function normalizeZipcode(value: unknown): string {
  const zipcode = String(value ?? '').replace(/\D/g, '');
  if (zipcode.length !== 8) {
    throw new ApplicationError('CEP deve conter exatamente 8 digitos numericos.');
  }
  return zipcode;
}

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default ({ strapi }: { strapi: Core.Strapi }) => {
  async function buildShippingProducts(items: PackageItem[]): Promise<ShippingProduct[]> {
    const byProduct = new Map<number, PackageItem>();
    for (const item of items) {
      const current = byProduct.get(item.productId);
      byProduct.set(item.productId, {
        productId: item.productId,
        quantity: (current?.quantity ?? 0) + item.quantity,
        unitPrice: item.unitPrice ?? current?.unitPrice,
      });
    }

    const products = await strapi.db.query('api::produto.produto').findMany({
      where: { id: { $in: Array.from(byProduct.keys()) } },
      select: ['id', 'name', 'weight', 'length', 'width', 'height', 'price', 'salePrice'],
    });

    const missingDimensions = products
      .filter((p: any) => !(p.weight && p.length && p.width && p.height))
      .map((p: any) => String(p.name ?? `Produto #${p.id}`));

    if (missingDimensions.length > 0) {
      throw new ApplicationError(
        `Os seguintes produtos precisam ter peso e dimensoes cadastrados: ${missingDimensions.join(', ')}.`,
      );
    }

    if (products.length !== byProduct.size) {
      throw new ApplicationError('Um ou mais produtos do carrinho nao foram encontrados.');
    }

    return products.map((product: any) => {
      const item = byProduct.get(Number(product.id))!;
      return {
        id: Number(product.id),
        name: String(product.name ?? `Produto #${product.id}`),
        weight: toNumber(product.weight),
        length: toNumber(product.length),
        width: toNumber(product.width),
        height: toNumber(product.height),
        quantity: item.quantity,
        insurance_value: item.unitPrice ?? toNumber(product.salePrice ?? product.price),
      };
    });
  }

  async function quote(params: { zipcode: unknown; orderItems: unknown }) {
    const zipcode = normalizeZipcode(params.zipcode);
    const items = normalizeCartItems(params.orderItems);
    const products = await buildShippingProducts(items);
    return calculateShipping({ toZipcode: zipcode, products });
  }

  return {
    async productsForLabel(items: PackageItem[]): Promise<ShippingProduct[]> {
      return buildShippingProducts(items);
    },

    async calculate(params: { zipcode: unknown; orderItems: unknown }) {
      return { data: await quote(params) };
    },

    async findOption(params: {
      zipcode: unknown;
      orderItems: unknown;
      serviceId: number | null;
    }): Promise<ShippingOption> {
      if (!params.serviceId) {
        throw new ApplicationError('Escolha uma opcao de frete.');
      }

      const options = await quote(params);
      const option = options.find((candidate) => candidate.id === params.serviceId);
      if (!option) {
        throw new ApplicationError(
          'A opcao de frete escolhida nao esta mais disponivel. Calcule o frete novamente.',
        );
      }

      return option;
    },

    async createLabelForOrder(orderId: number) {
      const { count } = await strapi.db.query(ORDER_UID).updateMany({
        where: { id: orderId, melhor_envio_cart_id: { $null: true } },
        data: { melhor_envio_cart_id: LABEL_IN_PROGRESS },
      });
      if (!count) return;

      let cartId: string | null = null;

      try {
        const order = await strapi.db.query(ORDER_UID).findOne({
          where: { id: orderId },
          select: ['id', 'orderNumber', 'shipping_service_id', 'recipient_address'],
          populate: { items: true },
        });

        const serviceId = Number(order?.shipping_service_id);
        const recipient = order?.recipient_address as RecipientAddress | null;
        if (!serviceId || !recipient || !order?.items?.length) {
          throw new Error(`Pedido ${orderId} sem servico de frete, destinatario ou itens.`);
        }

        const products = await buildShippingProducts(
          order.items.map((item: any) => ({
            productId: Number(item.productId),
            quantity: Number(item.quantity),
            unitPrice: toNumber(item.unitPrice),
          })),
        );

        cartId = await addToCart({
          orderId: order.orderNumber ?? orderId,
          serviceId,
          toAddress: recipient,
          products,
        });

        await strapi.db.query(ORDER_UID).update({
          where: { id: orderId },
          data: { melhor_envio_cart_id: cartId },
        });

        await purchaseLabel(cartId);
        await generateLabel(cartId);
        const labelUrl = await printLabel(cartId);

        await strapi.db.query(ORDER_UID).update({
          where: { id: orderId },
          data: { melhor_envio_label_url: labelUrl },
        });
      } catch (error) {
        if (!cartId) {
          await strapi.db.query(ORDER_UID).update({
            where: { id: orderId },
            data: { melhor_envio_cart_id: null },
          });
        }
        throw error;
      }
    },
  };
};
