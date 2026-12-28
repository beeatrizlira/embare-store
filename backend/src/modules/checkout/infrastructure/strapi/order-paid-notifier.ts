import type { Core } from '@strapi/strapi';
import { buildOrderEmailsModule } from '../../../order-emails/infrastructure/container';
import type { OrderPaidNotifier } from '../../application/ports';

export class StrapiOrderPaidNotifier implements OrderPaidNotifier {
  constructor(private readonly strapi: Core.Strapi) {}

  orderPaid(orderId: number): void {
    setImmediate(() => {
      const emails = buildOrderEmailsModule(this.strapi);
      if (!emails) return;
      emails.sendOrderPaidEmails
        .execute(orderId)
        .catch(() => this.strapi.log.error(`[email] pedido ${orderId}: erro inesperado`));
    });
  }
}
