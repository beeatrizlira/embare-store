export type EmailPaymentMethod = 'pix' | 'card';

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const MONEY = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);
}

export function formatMoney(reais: number): string {
  return MONEY.format(reais).replace(/\s/g, ' ');
}

export function itemLabel(productName: string, variantDescription: string | null): string {
  const variant = variantDescription?.trim();
  return variant ? `${productName} — ${variant}` : productName;
}

export function paymentMethodLabel(method: EmailPaymentMethod): string {
  return method === 'pix' ? 'Pix' : 'Cartão de crédito';
}
