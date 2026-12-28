import { formatMoney, itemLabel, paymentMethodLabel } from './email-format';
import { STORE_NAME, renderEmail, type EmailContent, type OrderEmailData } from './order-email';

function greeting(name: string | null): string {
  const firstName = name?.trim().split(/\s+/)[0];
  return firstName ? `Olá, ${firstName}!` : 'Olá!';
}

function deliveryLine(order: OrderEmailData): string | null {
  const service = [order.shippingCarrier, order.shippingService].filter(Boolean).join(' ');
  if (!service) return null;
  const days = order.shippingDeadline;
  if (!days) return service;
  return `${service} · prazo de ${days} ${days === 1 ? 'dia útil' : 'dias úteis'}`;
}

function couponLabel(code: string | null): string {
  return code ? `Cupom ${code}` : 'Cupom';
}

function valueLines(order: OrderEmailData): string[] {
  return [
    `Subtotal: ${formatMoney(order.subtotal)}`,
    order.couponDiscount > 0 ? `${couponLabel(order.couponCode)}: − ${formatMoney(order.couponDiscount)}` : '',
    order.pixDiscount > 0 ? `Desconto Pix: − ${formatMoney(order.pixDiscount)}` : '',
    `Frete: ${formatMoney(order.shippingTotal)}`,
    `Total: ${formatMoney(order.total)}`,
    order.paymentMethod ? `Forma de pagamento: ${paymentMethodLabel(order.paymentMethod)}` : '',
  ].filter(Boolean);
}

export function buildCustomerConfirmation(order: OrderEmailData, links: { statusUrl: string }): EmailContent {
  const delivery = deliveryLine(order);

  return renderEmail({
    subject: `Pedido ${order.orderNumber} confirmado — ${STORE_NAME}`,
    intro: [
      greeting(order.customerName),
      `Recebemos o pagamento do seu pedido ${order.orderNumber}. Obrigada por comprar na ${STORE_NAME}!`,
    ],
    sections: [
      {
        heading: 'Itens',
        lines: order.items.map(
          (item) => `${item.quantity}x ${itemLabel(item.productName, item.variantDescription)}: ${formatMoney(item.lineTotal)}`,
        ),
      },
      { heading: 'Valores', lines: valueLines(order) },
      { heading: 'Entrega', lines: [...order.addressLines, ...(delivery ? [delivery] : [])] },
    ],
    link: { label: 'Acompanhar pedido', url: links.statusUrl },
  });
}
