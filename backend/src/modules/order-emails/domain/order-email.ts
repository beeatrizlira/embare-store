import { escapeHtml, type EmailPaymentMethod } from './email-format';

export const STORE_NAME = 'Embare Pearls';

export interface OrderEmailItem {
  productName: string;
  variantDescription: string | null;
  quantity: number;
  lineTotal: number;
}

export interface OrderEmailData {
  id: number;
  orderNumber: string;
  publicToken: string;
  customerName: string | null;
  customerEmail: string | null;
  paymentMethod: EmailPaymentMethod | null;
  items: OrderEmailItem[];
  subtotal: number;
  couponCode: string | null;
  couponDiscount: number;
  pixDiscount: number;
  shippingTotal: number;
  total: number;
  shippingService: string | null;
  shippingCarrier: string | null;
  shippingDeadline: number | null;
  addressLines: string[];
  needsReview: boolean;
  reviewReason: string | null;
}

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export interface EmailSection {
  heading: string;
  lines: string[];
}

export interface EmailLayout {
  subject: string;
  intro: string[];
  sections: EmailSection[];
  link: { label: string; url: string } | null;
}

const paragraph = (text: string, style = 'margin:0 0 4px') => `<p style="${style}">${escapeHtml(text)}</p>`;

function renderHtml(layout: EmailLayout): string {
  const body = [
    ...layout.intro.map((line) => paragraph(line, 'margin:0 0 12px')),
    ...layout.sections.flatMap((section) => [
      `<h2 style="font-size:16px;margin:24px 0 8px">${escapeHtml(section.heading)}</h2>`,
      ...section.lines.map((line) => paragraph(line)),
    ]),
    layout.link
      ? `<p style="margin:24px 0 0"><a href="${escapeHtml(layout.link.url)}">${escapeHtml(layout.link.label)}</a></p>`
      : '',
    paragraph(STORE_NAME, 'margin:32px 0 0;color:#6b6b6b;font-size:12px'),
  ].filter(Boolean);

  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<body style="font-family:Arial,Helvetica,sans-serif;color:#222222;line-height:1.5">',
    ...body,
    '</body>',
    '</html>',
  ].join('\n');
}

function renderText(layout: EmailLayout): string {
  return [
    layout.intro.join('\n\n'),
    ...layout.sections.map((section) => [section.heading.toUpperCase(), ...section.lines].join('\n')),
    layout.link ? `${layout.link.label}: ${layout.link.url}` : '',
    `--\n${STORE_NAME}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function renderEmail(layout: EmailLayout): EmailContent {
  return { subject: layout.subject, html: renderHtml(layout), text: renderText(layout) };
}
