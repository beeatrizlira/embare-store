import type { Core } from '@strapi/strapi';
import { CreateCheckout } from '../application/create-checkout';
import { GetCheckoutStatus } from '../application/get-checkout-status';
import { HandlePaymentEvent } from '../application/handle-payment-event';
import type { PaymentGateway } from '../application/ports';
import { StrapiCatalog, resolvePublicAssetBaseUrl } from './strapi/catalog';
import { StrapiCouponValidator } from './strapi/coupon-validator';
import { StrapiCouponUsage, StrapiInventory } from './strapi/inventory';
import { StrapiLabelScheduler } from './strapi/label-scheduler';
import { StrapiOrderRepository } from './strapi/order-repository';
import { StrapiShippingQuoter } from './strapi/shipping-quoter';
import { StrapiTransactionRunner } from './strapi/transaction-runner';
import { StripePaymentGateway, type StripeClient } from './stripe/stripe-payment-gateway';
import { AsaasPaymentGateway, type AsaasGatewayConfig } from './asaas/asaas-payment-gateway';
import type { AsaasEnvironment } from './asaas/asaas-http';

type Env = Record<string, string | undefined>;

const ASAAS_ENVIRONMENTS: readonly string[] = ['sandbox', 'production'];
const MIN_WEBHOOK_TOKEN_LENGTH = 32;

export class PaymentConfigurationError extends Error {
  constructor(readonly variable: string) {
    super(`${variable} ausente ou inválida.`);
    this.name = 'PaymentConfigurationError';
  }
}

export function readAsaasConfig(env: Env): AsaasGatewayConfig {
  const read = (name: string, valid: (value: string) => boolean = () => true) => {
    const value = (env[name] ?? '').trim();
    if (!value || !valid(value)) throw new PaymentConfigurationError(name);
    return value;
  };
  return {
    apiKey: read('ASAAS_API_KEY'),
    environment: read('ASAAS_ENVIRONMENT', (value) => ASAAS_ENVIRONMENTS.includes(value)) as AsaasEnvironment,
    webhookToken: read('ASAAS_WEBHOOK_TOKEN', (value) => value.length >= MIN_WEBHOOK_TOKEN_LENGTH),
    storePublicUrl: read('STORE_PUBLIC_URL', (value) => value.startsWith('https://')),
  };
}

export interface CheckoutModule {
  createCheckout: Pick<CreateCheckout, 'execute'>;
  handlePaymentEvent: HandlePaymentEvent;
  getCheckoutStatus: GetCheckoutStatus;
  payments: PaymentGateway;
}

const stripeClients = new Map<string, StripeClient>();

function requireEnv(env: Env, name: string): string {
  const value = (env[name] ?? '').trim();
  if (!value) throw new Error(`${name} nao configurada.`);
  return value;
}

function stripeClient(secretKey: string): StripeClient {
  let client = stripeClients.get(secretKey);
  if (!client) {
    const Stripe: new (key: string) => StripeClient = require('stripe');
    client = new Stripe(secretKey);
    stripeClients.set(secretKey, client);
  }
  return client;
}

function paymentGateway(env: Env): PaymentGateway {
  return new StripePaymentGateway(stripeClient(requireEnv(env, 'STRIPE_SECRET_KEY')), {
    successUrl: requireEnv(env, 'STRIPE_SUCCESS_URL'),
    cancelUrl: requireEnv(env, 'STRIPE_CANCEL_URL'),
    webhookSecret: requireEnv(env, 'STRIPE_WEBHOOK_SECRET'),
  });
}

export function buildCheckoutModule(strapi: Core.Strapi, env: Env = process.env): CheckoutModule {
  const orders = new StrapiOrderRepository(strapi);
  const logger = strapi.log;
  let payments: PaymentGateway | null = null;
  const lazyPayments: PaymentGateway = {
    createSession: (input) => (payments ??= paymentGateway(env)).createSession(input),
    parseWebhook: (rawBody, signature) => (payments ??= paymentGateway(env)).parseWebhook(rawBody, signature),
  };

  const catalog = new StrapiCatalog(strapi, resolvePublicAssetBaseUrl(env));
  const coupons = new StrapiCouponValidator(strapi);
  const shipping = new StrapiShippingQuoter(strapi);

  return {
    payments: lazyPayments,
    createCheckout: {
      execute: async (input) => {
        const asaas = new AsaasPaymentGateway(readAsaasConfig(env));
        return new CreateCheckout({ catalog, coupons, shipping, orders, payments: asaas, logger }).execute(input);
      },
    },
    handlePaymentEvent: new HandlePaymentEvent({
      orders,
      transactions: new StrapiTransactionRunner(strapi),
      inventory: new StrapiInventory(strapi),
      couponUsage: new StrapiCouponUsage(strapi),
      labels: new StrapiLabelScheduler(strapi),
      logger,
    }),
    getCheckoutStatus: new GetCheckoutStatus({ orders }),
  };
}
