import type { Core } from '@strapi/strapi';

const PRODUCT_UID = 'api::produto.produto';
const VARIANT_UID = 'api::produto-variante.produto-variante';
const COUPON_UID = 'api::cupom.cupom';
const ORDER_UID = 'api::pedido.pedido';

const uniqueSuffix = () => Math.random().toString(36).slice(2, 8);

export interface SeededProduct {
  documentId: string;
  publishedId: number;
}

export async function createProduct(
  app: Core.Strapi,
  data: { price: number; stock: number | null; name?: string },
): Promise<SeededProduct> {
  const name = data.name ?? `Anel ${uniqueSuffix()}`;
  const doc = await app.documents(PRODUCT_UID as any).create({
    data: {
      name,
      slug: name.toLowerCase().replace(/\s+/g, '-'),
      price: data.price,
      stock: data.stock,
      weight: 0.1,
      length: 10,
      width: 10,
      height: 2,
    } as any,
    status: 'published',
  });
  const rows = await app.db.query(PRODUCT_UID).findMany({ where: { documentId: doc.documentId } });
  return { documentId: doc.documentId, publishedId: rows.find((row: any) => row.publishedAt).id };
}

export async function createVariant(
  app: Core.Strapi,
  product: SeededProduct,
  data: { price: number; stock: number | null },
): Promise<SeededProduct> {
  const doc = await app.documents(VARIANT_UID as any).create({
    data: {
      slug: `variante-${uniqueSuffix()}`,
      price: data.price,
      stock: data.stock,
      produto: product.documentId,
    } as any,
    status: 'published',
  });
  const rows = await app.db.query(VARIANT_UID).findMany({ where: { documentId: doc.documentId } });
  return { documentId: doc.documentId, publishedId: rows.find((row: any) => row.publishedAt).id };
}

export async function stocksOf(app: Core.Strapi, uid: 'product' | 'variant', documentId: string) {
  const rows = await app.db
    .query(uid === 'product' ? PRODUCT_UID : VARIANT_UID)
    .findMany({ where: { documentId } });
  return rows.map((row: any) => row.stock);
}

export async function createCoupon(
  app: Core.Strapi,
  data: { code: string; discountValue: number; usageLimit?: number | null },
) {
  return app.db.query(COUPON_UID).create({
    data: {
      code: data.code,
      discountType: 'fixed',
      discountValue: data.discountValue,
      usageLimit: data.usageLimit ?? null,
      usageCount: 0,
      isActive: true,
    },
  });
}

export async function couponUsage(app: Core.Strapi, couponId: number) {
  return (await app.db.query(COUPON_UID).findOne({ where: { id: couponId } })).usageCount;
}

export async function createPendingOrder(
  app: Core.Strapi,
  data: {
    productId: number;
    unitPrice: number;
    quantity?: number;
    couponId?: number;
    paymentCheckoutId?: string;
    paymentMethod?: 'pix' | 'card';
  },
) {
  const quantity = data.quantity ?? 1;
  const lineTotal = data.unitPrice * quantity;
  return app.entityService.create(ORDER_UID as any, {
    data: {
      orderNumber: `PED-T-${uniqueSuffix()}`,
      customerEmail: 'cliente@teste.local',
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      currency: 'BRL',
      items: [
        { productId: data.productId, quantity, unitPrice: data.unitPrice, lineTotal, productName: 'Anel Teste' },
      ],
      subtotal: lineTotal,
      discountTotal: 0,
      shippingTotal: 0,
      total: lineTotal,
      ...(data.couponId ? { coupon: data.couponId } : {}),
      ...(data.paymentCheckoutId ? { paymentCheckoutId: data.paymentCheckoutId } : {}),
      ...(data.paymentMethod ? { paymentMethod: data.paymentMethod } : {}),
      recipient_address: RECIPIENT,
    } as any,
  }) as Promise<any>;
}

export async function orderById(app: Core.Strapi, id: number) {
  return app.db.query(ORDER_UID).findOne({ where: { id } });
}

export const RECIPIENT = {
  name: 'Cliente Teste',
  cpf: '12345678909',
  email: 'cliente@teste.local',
  phone: '11999999999',
  zipcode: '01001000',
  street: 'Rua A',
  number: '1',
  neighborhood: 'Centro',
  city: 'Sao Paulo',
  state: 'SP',
};
