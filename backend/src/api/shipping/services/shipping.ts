import { calculateShipping } from '../../services/melhorEnvio';

interface OrderItem {
  productId: number;
  quantity: number;
}

interface CalculateParams {
  zipcode: string;
  orderItems: OrderItem[];
}

export default ({ strapi }: { strapi: any }) => ({
  async calculate({ zipcode, orderItems }: CalculateParams) {
    // 1. Valida CEP: exatamente 8 dígitos numéricos
    const cleanZip = String(zipcode ?? '').replace(/\D/g, '');
    if (cleanZip.length !== 8) {
      const err: any = new Error('CEP deve conter exatamente 8 dígitos numéricos.');
      err.status = 400;
      throw err;
    }

    if (!Array.isArray(orderItems) || orderItems.length === 0) {
      const err: any = new Error('Envie ao menos 1 item para calcular o frete.');
      err.status = 400;
      throw err;
    }

    // 2. Busca produtos no banco para obter peso e dimensões
    const productIds = [...new Set(orderItems.map((i) => Number(i.productId)).filter(Boolean))];

    const products = await Promise.all(
      productIds.map((id) =>
        strapi.db.query('api::produto.produto').findOne({
          where: { id },
          select: ['id', 'name', 'weight', 'length', 'width', 'height', 'price', 'salePrice'],
        }),
      ),
    );

    // 3. Identifica produtos sem peso ou dimensões e retorna erro 400
    const productMap = new Map<number, Record<string, unknown>>();
    const missingDimensions: string[] = [];

    for (const product of products) {
      if (!product) continue;
      const id = Number(product.id);
      productMap.set(id, product);

      const hasDimensions =
        product.weight && product.length && product.width && product.height;
      if (!hasDimensions) {
        missingDimensions.push(String(product.name ?? `Produto #${id}`));
      }
    }

    if (missingDimensions.length > 0) {
      const err: any = new Error(
        `Os seguintes produtos precisam ter peso e dimensões cadastrados: ${missingDimensions.join(', ')}.`,
      );
      err.status = 400;
      throw err;
    }

    // 4. Monta pacotes multiplicando peso/dimensões pela quantity
    const shippingProducts = orderItems
      .map((item) => {
        const product = productMap.get(Number(item.productId));
        if (!product) return null;
        return {
          id: Number(product.id),
          weight: Number(product.weight),
          length: Number(product.length),
          width: Number(product.width),
          height: Number(product.height),
          quantity: Number(item.quantity),
          insurance_value: Number(product.salePrice ?? product.price ?? 0),
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    // 5. Chama Melhor Envio
    const options = await calculateShipping({ toZipcode: cleanZip, products: shippingProducts });

    // 6. Retorna as opções
    return { data: options };
  },
});
