import { buildCustomerConfirmation } from '../domain/customer-confirmation';
import type { EmailContent, OrderEmailData } from '../domain/order-email';
import { buildStoreNotice } from '../domain/store-notice';
import { EmailSendError, type EmailSender, type Logger, type OrderEmailSource, type OrderEmailsConfig } from './ports';

export interface SendOrderPaidEmailsDeps {
  source: OrderEmailSource;
  sender: EmailSender;
  logger: Logger;
  config: OrderEmailsConfig;
}

interface EmailKind {
  name: string;
  sent: string;
}

const CONFIRMATION: EmailKind = { name: 'confirmação', sent: 'confirmação enviada' };
const STORE_NOTICE: EmailKind = { name: 'aviso da loja', sent: 'aviso da loja enviado' };

export class SendOrderPaidEmails {
  constructor(private readonly deps: SendOrderPaidEmailsDeps) {}

  async execute(orderId: number): Promise<void> {
    const { source, logger, config } = this.deps;
    const order = await source.find(orderId);
    if (!order) {
      logger.warn(`[email] pedido ${orderId}: não encontrado`);
      return;
    }

    if (order.customerEmail) {
      await this.send(order, CONFIRMATION, order.customerEmail, buildCustomerConfirmation(order, { statusUrl: this.statusUrl(order) }));
    } else {
      logger.warn(`[email] pedido ${order.id}: confirmação sem destinatário`);
    }

    if (config.storeEmail) {
      await this.send(order, STORE_NOTICE, config.storeEmail, buildStoreNotice(order, { adminUrl: this.adminUrl(order) }));
    }
  }

  private statusUrl(order: OrderEmailData): string {
    return `${this.deps.config.storePublicUrl}/checkout/sucesso?pedido=${encodeURIComponent(order.publicToken)}`;
  }

  private adminUrl(order: OrderEmailData): string | null {
    const base = this.deps.config.strapiPublicUrl;
    return base ? `${base}/admin/pedidos/${order.id}` : null;
  }

  private async send(order: OrderEmailData, kind: EmailKind, to: string, content: EmailContent): Promise<void> {
    const { sender, logger, config } = this.deps;
    try {
      await sender.send({ from: config.from, to, ...content });
      logger.info(`[email] pedido ${order.id}: ${kind.sent}`);
    } catch (error) {
      const reason = error instanceof EmailSendError ? error.message : 'erro inesperado';
      logger.error(`[email] pedido ${order.id}: falha ao enviar ${kind.name} (${reason})`);
    }
  }
}
