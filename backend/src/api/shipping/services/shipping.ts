import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { normalizeCartItems } from '../../../utils/cart';
import { calculateShipping, type ShippingOption, type ShippingProduct } from '../../../services/melhorEnvio';
import { ActionNotAllowedError, LabelInProgressError } from '../../../modules/orders/domain/errors';
import { buildOrdersModule } from '../../../modules/orders/infrastructure/container';

const { ApplicationError } = errors;

type PackageItem = {
  productId: number;
  quantity: number;
  unitPrice?: number;
};

function normalizeZipcode(value: unknown): string {
  const zipcode = String(value ?? '').replace(/\D/g, '');
  if (zipcode.length !== 8) {
    throw new ApplicationError('CEP deve conter exatamente 8 dígitos numéricos.');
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
      throw new ApplicationError('Um ou mais produtos do carrinho não foram encontrados.');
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
        throw new ApplicationError('Escolha uma opção de frete.');
      }

      const options = await quote(params);
      const option = options.find((candidate) => candidate.id === params.serviceId);
      if (!option) {
        throw new ApplicationError(
          'A opção de frete escolhida não está mais disponível. Calcule o frete novamente.',
        );
      }

      return option;
    },

    async createLabelForOrder(orderId: number) {
      try {
        await buildOrdersModule(strapi).generateLabel.execute(orderId);
      } catch (error) {
        if (error instanceof LabelInProgressError || error instanceof ActionNotAllowedError) return;
        throw error;
      }
    },
  };
};
