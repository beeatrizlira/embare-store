import { factories } from '@strapi/strapi';
import {
  InvalidWebhookTokenError,
  type PaymentNotice,
} from '../../../modules/checkout/application/ports';
import {
  CheckoutError,
  CheckoutNotFoundError,
  PaymentUnavailableError,
} from '../../../modules/checkout/domain/errors';
import {
  PaymentConfigurationError,
  buildCheckoutModule,
} from '../../../modules/checkout/infrastructure/container';
import { buildAccountsModule } from '../../../modules/accounts/infrastructure/container';
import { respondWithAccountError } from '../../../modules/accounts/infrastructure/http/account-error-response';
import { resolveOptionalUser } from '../../../utils/optional-user';

const CLIENT_ERROR_NAMES = new Set(['ApplicationError', 'ValidationError', 'YupValidationError']);

function isClientError(error: unknown): error is Error {
  if (error instanceof PaymentUnavailableError) return false;
  if (error instanceof CheckoutError) return true;
  return error instanceof Error && CLIENT_ERROR_NAMES.has(error.name);
}

function publicMessageOf(error: unknown): string {
  return error instanceof CheckoutError ? error.publicMessage : (error as Error).message;
}

const identityOf = (ctx: any) => ({ userId: ctx.state.user.id, email: ctx.state.user.email });

function getSingleHeaderValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.length > 0) {
    return String(value[0] ?? '');
  }
  return '';
}

export default factories.createCoreController(
  'api::pedido.pedido' as any,
  ({ strapi }) => {
    const checkout = buildCheckoutModule(strapi);
    const accounts = buildAccountsModule(strapi);

    return {
      async createCheckoutSession(ctx) {
        const user = await resolveOptionalUser(strapi, ctx);
        const payload = (ctx.request.body ?? {}) as Record<string, unknown>;

        try {
          const data = await checkout.createCheckout.execute({
            items: payload.items,
            recipient: payload.recipient_address,
            customerEmail: payload.customerEmail ?? user?.email,
            couponCode: payload.couponCode,
            shippingServiceId: payload.shipping_service_id,
            paymentMethod: payload.paymentMethod,
            userId: typeof user?.id === 'number' ? user.id : null,
          });
          ctx.body = { data };
        } catch (error) {
          if (error instanceof PaymentConfigurationError) {
            strapi.log.error(`[checkout/session] pagamento não configurado: ${error.message}`);
            return ctx.internalServerError('Pagamento indisponível no momento.');
          }
          if (isClientError(error)) return ctx.badRequest(publicMessageOf(error));
          if (error instanceof PaymentUnavailableError) return ctx.badGateway(error.publicMessage);
          strapi.log.error('[checkout/session] erro inesperado', error);
          return ctx.internalServerError(new PaymentUnavailableError().publicMessage);
        }
      },

      async checkoutStatus(ctx) {
        try {
          ctx.body = { data: await checkout.getCheckoutStatus.execute(ctx.params.token) };
        } catch (error) {
          if (error instanceof CheckoutNotFoundError) return ctx.notFound(error.publicMessage);
          throw error;
        }
      },

      async asaasWebhook(ctx) {
        let gateway: ReturnType<typeof checkout.paymentGateway>;
        try {
          gateway = checkout.paymentGateway();
        } catch (error) {
          if (!(error instanceof PaymentConfigurationError)) throw error;
          strapi.log.error(`[asaas/webhook] pagamento não configurado: ${error.message}`);
          return ctx.internalServerError('Pagamento indisponível no momento.');
        }

        let notice: PaymentNotice;
        try {
          notice = gateway.parseNotice(
            ctx.request.body,
            getSingleHeaderValue(ctx.request.headers['asaas-access-token']),
          );
        } catch (error) {
          if (!(error instanceof InvalidWebhookTokenError)) throw error;
          strapi.log.warn('[asaas/webhook] token inválido.');
          return ctx.unauthorized(error.message);
        }

        try {
          const result = await checkout.handlePaymentNotice(gateway).execute(notice);
          ctx.body = { received: true, handled: result.handled, updated: result.updated };
        } catch (error) {
          strapi.log.error('[asaas/webhook] falha ao conferir o pagamento no Asaas', error);
          return ctx.internalServerError('Pagamento indisponível no momento.');
        }
      },

      async me(ctx) {
        const result = await accounts.listMyOrders.execute({ ...identityOf(ctx), page: ctx.query.page });
        const { rows, ...pagination } = result;
        ctx.body = { data: rows, meta: { pagination } };
      },

      async meOne(ctx) {
        try {
          ctx.body = {
            data: await accounts.getMyOrder.execute({ ...identityOf(ctx), orderNumber: ctx.params.orderNumber }),
          };
        } catch (error) {
          respondWithAccountError(ctx, error);
        }
      },
  };
  },
);
