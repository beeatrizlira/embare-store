import type { Core } from '@strapi/strapi';
import { CreateCheckout } from '../application/create-checkout';
import { GetCheckoutStatus } from '../application/get-checkout-status';
import { HandlePaymentNotice } from '../application/handle-payment-notice';
import type { PaymentGateway, PaymentSnapshotReader } from '../application/ports';
import { StrapiCatalog, resolvePublicAssetBaseUrl } from './strapi/catalog';
import { StrapiCouponValidator } from './strapi/coupon-validator';
import { StrapiCouponUsage, StrapiInventory } from './strapi/inventory';
import { StrapiLabelScheduler } from './strapi/label-scheduler';
import { StrapiOrderPaidNotifier } from './strapi/order-paid-notifier';
import { StrapiOrderRepository } from './strapi/order-repository';
import { StrapiShippingQuoter } from './strapi/shipping-quoter';
import { StrapiTransactionRunner } from './strapi/transaction-runner';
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
  paymentGateway(): PaymentGateway;
  createCheckout: Pick<CreateCheckout, 'execute'>;
  handlePaymentNotice(payments: PaymentSnapshotReader): Pick<HandlePaymentNotice, 'execute'>;
  getCheckoutStatus: GetCheckoutStatus;
}

export function buildCheckoutModule(strapi: Core.Strapi, env: Env = process.env): CheckoutModule {
  const orders = new StrapiOrderRepository(strapi);
  const logger = strapi.log;
  const catalog = new StrapiCatalog(strapi, resolvePublicAssetBaseUrl(env));
  const coupons = new StrapiCouponValidator(strapi);
  const shipping = new StrapiShippingQuoter(strapi);
  const transactions = new StrapiTransactionRunner(strapi);
  const inventory = new StrapiInventory(strapi);
  const couponUsage = new StrapiCouponUsage(strapi);
  const labels = new StrapiLabelScheduler(strapi);
  const notifier = new StrapiOrderPaidNotifier(strapi);
  const paymentGateway = () => new AsaasPaymentGateway(readAsaasConfig(env));

  return {
    paymentGateway,
    createCheckout: {
      execute: async (input) => {
        const payments = paymentGateway();
        return new CreateCheckout({ catalog, coupons, shipping, orders, payments, logger }).execute(input);
      },
    },
    handlePaymentNotice: (payments) =>
      new HandlePaymentNotice({ orders, payments, transactions, inventory, couponUsage, labels, notifier, logger }),
    getCheckoutStatus: new GetCheckoutStatus({ orders }),
  };
}
