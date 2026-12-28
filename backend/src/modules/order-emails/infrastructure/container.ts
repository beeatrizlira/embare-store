import type { Core } from '@strapi/strapi';
import { resolvePublicAssetBaseUrl } from '../../checkout/infrastructure/strapi/catalog';
import type { OrderEmailsConfig } from '../application/ports';
import { SendOrderPaidEmails } from '../application/send-order-paid-emails';
import { ResendEmailSender } from './resend/resend-email-sender';
import { StrapiOrderEmailSource } from './strapi/order-email-source';

type Env = Record<string, string | undefined>;

const REQUIRED = ['RESEND_API_KEY', 'EMAIL_FROM'] as const;

const read = (env: Env, name: string): string => (env[name] ?? '').trim();

export function emailConfigWarnings(env: Env): string[] {
  const missing = REQUIRED.filter((name) => !read(env, name));
  if (missing.length > 0) return missing.map((name) => `[email] envio desligado: falta ${name}`);
  if (!read(env, 'STORE_NOTIFICATION_EMAIL')) return ['[email] aviso da loja desligado: falta STORE_NOTIFICATION_EMAIL'];
  return [];
}

export function readEmailConfig(env: Env): { apiKey: string; config: OrderEmailsConfig } | null {
  if (REQUIRED.some((name) => !read(env, name))) return null;
  return {
    apiKey: read(env, 'RESEND_API_KEY'),
    config: {
      from: read(env, 'EMAIL_FROM'),
      storeEmail: read(env, 'STORE_NOTIFICATION_EMAIL') || null,
      storePublicUrl: read(env, 'STORE_PUBLIC_URL').replace(/\/+$/, ''),
      strapiPublicUrl: resolvePublicAssetBaseUrl(env) || null,
    },
  };
}

export interface OrderEmailsModule {
  sendOrderPaidEmails: SendOrderPaidEmails;
}

export function buildOrderEmailsModule(strapi: Core.Strapi, env: Env = process.env): OrderEmailsModule | null {
  const settings = readEmailConfig(env);
  if (!settings) return null;
  return {
    sendOrderPaidEmails: new SendOrderPaidEmails({
      source: new StrapiOrderEmailSource(strapi),
      sender: new ResendEmailSender(settings.apiKey),
      logger: strapi.log,
      config: settings.config,
    }),
  };
}
