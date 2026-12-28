import type { OrderEmailData } from './order-email';

export function orderEmailData(overrides: Partial<OrderEmailData> = {}): OrderEmailData {
  return {
    id: 12,
    orderNumber: 'PED-20261228-ABC123',
    publicToken: 'tokenPublicoDoPedido12',
    customerName: 'Ana Souza',
    customerEmail: 'ana@cliente.test',
    paymentMethod: 'pix',
    items: [
      { productName: 'Brinco Pérola', variantDescription: 'Dourado', quantity: 2, lineTotal: 179.8 },
      { productName: 'Colar Fino', variantDescription: null, quantity: 1, lineTotal: 1149.9 },
    ],
    subtotal: 1329.7,
    couponCode: null,
    couponDiscount: 0,
    pixDiscount: 0,
    shippingTotal: 15,
    total: 1344.7,
    shippingService: 'PAC',
    shippingCarrier: 'Correios',
    shippingDeadline: 5,
    addressLines: ['Ana Souza', 'Rua das Flores, 10 - Apto 2', 'Centro - Rio de Janeiro/RJ', 'CEP 20040-002'],
    needsReview: false,
    reviewReason: null,
    ...overrides,
  };
}
