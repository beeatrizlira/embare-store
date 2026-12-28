import { describe, expect, it } from 'vitest';
import { toOrderDetail, toOrderSummary } from './customer-order-view';

const ROW = {
  id: 12,
  documentId: 'doc12',
  orderNumber: 'PED-20261228-ABC123',
  createdAt: new Date('2026-12-28T15:30:00.000Z'),
  status: 'shipped',
  paymentStatus: 'paid',
  paymentMethod: 'pix',
  customerEmail: 'ana@cliente.test',
  customerName: 'Ana Souza',
  publicToken: 'tokenPublicoSecreto123',
  paymentCheckoutId: 'chk_segredo_456',
  notes: 'Nota interna da loja',
  metadata: { asaas: 'dado-interno' },
  needsReview: true,
  stockApplied: true,
  reviewedBy: 'admin@loja.test',
  melhor_envio_cart_id: 'cart-789',
  melhor_envio_label_url: 'https://etiqueta.test/label.pdf',
  shipping_service_id: 2,
  subtotal: '199.80',
  discountTotal: '19.98',
  pixDiscount: '8.99',
  shippingTotal: '25.50',
  total: '196.33',
  couponCode: 'BEMVINDA',
  shipping_service: 'SEDEX',
  shipping_carrier: 'Correios',
  shipping_deadline: 3,
  shipping_tracking_code: 'BR123456789BR',
  recipient_address: {
    name: 'Ana Souza',
    cpf: '52998224725',
    phone: '11987654321',
    email: 'ana@cliente.test',
    zipcode: '01001000',
    street: 'Rua das Flores',
    number: '123',
    complement: 'Apto 45',
    neighborhood: 'Centro',
    city: 'São Paulo',
    state: 'SP',
  },
  items: [
    { id: 1, productId: 7, productName: 'Brinco Pérola', variantDescription: 'Dourado', quantity: 2, unitPrice: '99.90', lineTotal: '199.80', metadata: { x: 1 } },
    { id: 2, productId: 8, productName: 'Colar', variantDescription: null, quantity: 1, unitPrice: '0', lineTotal: '0', metadata: null },
  ],
};

describe('CONTA-28: toOrderSummary', () => {
  it('tem só número, data, status e total', () => {
    expect(toOrderSummary(ROW)).toEqual({
      orderNumber: 'PED-20261228-ABC123',
      createdAt: '2026-12-28T15:30:00.000Z',
      status: 'shipped',
      total: 196.33,
    });
  });
});

describe('CONTA-30 e CONTA-32: toOrderDetail', () => {
  it('monta o detalhe com os valores do pedido', () => {
    expect(toOrderDetail(ROW)).toEqual({
      orderNumber: 'PED-20261228-ABC123',
      createdAt: '2026-12-28T15:30:00.000Z',
      status: 'shipped',
      total: 196.33,
      paymentMethod: 'pix',
      items: [
        { productName: 'Brinco Pérola', variantDescription: 'Dourado', quantity: 2, lineTotal: 199.8 },
        { productName: 'Colar', variantDescription: null, quantity: 1, lineTotal: 0 },
      ],
      subtotal: 199.8,
      couponCode: 'BEMVINDA',
      couponDiscount: 19.98,
      pixDiscount: 8.99,
      shippingTotal: 25.5,
      addressLines: ['Ana Souza', 'Rua das Flores, 123 - Apto 45', 'Centro - São Paulo/SP', 'CEP 01001-000'],
      shippingService: 'SEDEX',
      shippingCarrier: 'Correios',
      shippingDeadline: 3,
      trackingCode: 'BR123456789BR',
    });
  });

  it('tem exatamente as chaves do design', () => {
    const detail = toOrderDetail(ROW);
    expect(Object.keys(detail).sort()).toEqual(
      [
        'orderNumber', 'createdAt', 'status', 'total', 'paymentMethod', 'items', 'subtotal', 'couponCode',
        'couponDiscount', 'pixDiscount', 'shippingTotal', 'addressLines', 'shippingService', 'shippingCarrier',
        'shippingDeadline', 'trackingCode',
      ].sort(),
    );
    expect(Object.keys(detail.items[0]).sort()).toEqual(['lineTotal', 'productName', 'quantity', 'variantDescription']);
  });

  it('não vaza token público, pagamento, notas, metadados, dados internos, CPF nem telefone', () => {
    const json = JSON.stringify(toOrderDetail(ROW));
    for (const secret of [
      'tokenPublicoSecreto123', 'chk_segredo_456', 'Nota interna da loja', 'dado-interno', 'admin@loja.test',
      'cart-789', 'etiqueta.test', '52998224725', '11987654321', 'ana@cliente.test', 'needsReview', 'stockApplied',
    ]) {
      expect(json).not.toContain(secret);
    }
  });

  it('código de rastreio nulo quando o pedido não foi enviado', () => {
    expect(toOrderDetail({ ...ROW, status: 'paid', shipping_tracking_code: null }).trackingCode).toBeNull();
    expect(toOrderDetail({ ...ROW, status: 'paid', shipping_tracking_code: '' }).trackingCode).toBeNull();
  });

  it('sem cupom, forma de pagamento, entrega nem endereço, os campos ficam nulos ou vazios', () => {
    const detail = toOrderDetail({
      ...ROW,
      paymentMethod: null,
      couponCode: null,
      discountTotal: null,
      pixDiscount: '0',
      shipping_service: null,
      shipping_carrier: '',
      shipping_deadline: null,
      recipient_address: null,
      items: undefined,
    });
    expect(detail).toMatchObject({
      paymentMethod: null,
      couponCode: null,
      couponDiscount: 0,
      pixDiscount: 0,
      shippingService: null,
      shippingCarrier: null,
      shippingDeadline: null,
      addressLines: [],
      items: [],
    });
  });
});
