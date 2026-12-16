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

type Env = Record<string, string | undefined>;

export interface CheckoutModule {
  createCheckout: CreateCheckout;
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

  return {
    payments: lazyPayments,
    createCheckout: new CreateCheckout({
      catalog: new StrapiCatalog(strapi, resolvePublicAssetBaseUrl(env)),
      coupons: new StrapiCouponValidator(strapi),
      shipping: new StrapiShippingQuoter(strapi),
      orders,
      payments: lazyPayments,
      logger,
    }),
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
