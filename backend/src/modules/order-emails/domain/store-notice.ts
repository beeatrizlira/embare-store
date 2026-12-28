import { formatMoney, itemLabel, paymentMethodLabel } from './email-format';
import { renderEmail, type EmailContent, type EmailSection, type OrderEmailData } from './order-email';

const MISSING_REASON = 'Motivo não informado.';

function reviewSection(order: OrderEmailData): EmailSection[] {
  if (!order.needsReview) return [];
  const reason = order.reviewReason?.trim();
  return [{ heading: 'Revisão', lines: [reason ? `Motivo: ${reason}` : MISSING_REASON] }];
}

export function buildStoreNotice(order: OrderEmailData, links: { adminUrl: string | null }): EmailContent {
  const subject = order.needsReview
    ? `Pedido ${order.orderNumber} precisa de revisão`
    : `Novo pedido ${order.orderNumber} — ${formatMoney(order.total)}`;

  return renderEmail({
    subject,
    intro: [
      order.needsReview
        ? `O pagamento do pedido ${order.orderNumber} foi confirmado, mas o pedido precisa de revisão antes do envio.`
        : `O pagamento do pedido ${order.orderNumber} foi confirmado.`,
    ],
    sections: [
      ...reviewSection(order),
      {
        heading: 'Pedido',
        lines: [
          `Cliente: ${order.customerName?.trim() || '—'}`,
          `E-mail: ${order.customerEmail ?? '—'}`,
          `Total: ${formatMoney(order.total)}`,
          ...(order.paymentMethod ? [`Forma de pagamento: ${paymentMethodLabel(order.paymentMethod)}`] : []),
        ],
      },
      {
        heading: 'Itens',
        lines: order.items.map((item) => `${item.quantity}x ${itemLabel(item.productName, item.variantDescription)}`),
      },
    ],
    link: links.adminUrl ? { label: 'Abrir no admin', url: links.adminUrl } : null,
  });
}
