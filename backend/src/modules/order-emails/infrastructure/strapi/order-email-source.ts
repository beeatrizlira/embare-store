import type { Core } from '@strapi/strapi';
import { formatAddressLines } from '../../../orders/domain/shipping-address';
import { StrapiAdminOrderRepository } from '../../../orders/infrastructure/strapi/admin-order-repository';
import type { OrderEmailSource } from '../../application/ports';
import type { OrderEmailData } from '../../domain/order-email';

const ORDER_UID = 'api::pedido.pedido';

export class StrapiOrderEmailSource implements OrderEmailSource {
  private readonly orders: StrapiAdminOrderRepository;

  constructor(private readonly strapi: Core.Strapi) {
    this.orders = new StrapiAdminOrderRepository(strapi);
  }

  async find(orderId: number): Promise<OrderEmailData | null> {
    const record = await this.orders.findById(orderId);
    if (!record) return null;

    const tokenRow = (await this.strapi.db
      .query(ORDER_UID as any)
      .findOne({ where: { id: orderId }, select: ['publicToken'] })) as { publicToken?: string | null } | null;

    return {
      id: record.id,
      orderNumber: record.orderNumber,
      publicToken: tokenRow?.publicToken ?? '',
      customerName: record.customerName,
      customerEmail: record.customerEmail || null,
      paymentMethod: record.paymentMethod,
      items: record.items.map((item) => ({
        productName: item.productName,
        variantDescription: item.variantDescription,
        quantity: item.quantity,
        lineTotal: item.lineTotal,
      })),
      subtotal: record.subtotal,
      couponCode: record.couponCode,
      couponDiscount: record.discountTotal,
      pixDiscount: record.pixDiscount,
      shippingTotal: record.shippingTotal,
      total: record.total,
      shippingService: record.shippingService,
      shippingCarrier: record.shippingCarrier,
      shippingDeadline: record.shippingDeadline,
      addressLines: formatAddressLines(record.recipient),
      needsReview: record.needsReview,
      reviewReason: record.notes,
    };
  }
}
