import { factories } from '@strapi/strapi';
import { CheckoutError, PaymentUnavailableError } from '../../../modules/checkout/domain/errors';
import { buildCheckoutModule } from '../../../modules/checkout/infrastructure/container';
import { resolveOptionalUser } from '../../../utils/optional-user';

let cachedStripeClient: any = null;

const CLIENT_ERROR_NAMES = new Set(['ApplicationError', 'ValidationError', 'YupValidationError']);

function isClientError(error: unknown): error is Error {
  if (error instanceof PaymentUnavailableError) return false;
  if (error instanceof CheckoutError) return true;
  return error instanceof Error && CLIENT_ERROR_NAMES.has(error.name);
}

function publicMessageOf(error: unknown): string {
  return error instanceof CheckoutError ? error.publicMessage : (error as Error).message;
}

function parsePositiveInt(value: unknown, fallback: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.floor(parsed);
}

async function getOrCreateClienteByUserId(strapi: any, user: any) {
  const existing = await strapi.db.query('api::cliente.cliente').findOne({
    where: { user: { id: user.id } },
    select: ['id'],
  });

  if (existing) return existing;

  return strapi.db.query('api::cliente.cliente').create({
    data: {
      user: user.id,
      fullName: user.username ?? null,
      isActive: true,
    },
    select: ['id'],
  });
}

function getStripeClient() {
  const secretKey = String(process.env.STRIPE_SECRET_KEY ?? '').trim();
  if (!secretKey) {
    throw new Error('STRIPE_SECRET_KEY nao configurada.');
  }

  if (!cachedStripeClient) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Stripe = require('stripe');
    cachedStripeClient = new Stripe(secretKey);
  }

  return cachedStripeClient;
}

function getSingleHeaderValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.length > 0) {
    return String(value[0] ?? '');
  }
  return '';
}

function getWebhookRawBody(ctx: any): Buffer | string | null {
  const unparsedSymbol = Symbol.for('unparsedBody');
  const unparsedBody = ctx.request?.body?.[unparsedSymbol];

  if (Buffer.isBuffer(unparsedBody)) {
    return unparsedBody;
  }

  if (typeof unparsedBody === 'string' && unparsedBody.length > 0) {
    return unparsedBody;
  }

  if (typeof ctx.request?.rawBody === 'string' && ctx.request.rawBody.length > 0) {
    return ctx.request.rawBody;
  }

  return null;
}

export default factories.createCoreController(
  'api::pedido.pedido' as any,
  ({ strapi }) => {
    const checkout = buildCheckoutModule(strapi);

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
          if (isClientError(error)) return ctx.badRequest(publicMessageOf(error));
          if (!(error instanceof PaymentUnavailableError)) {
            strapi.log.error('[checkout/session] erro inesperado', error);
          }
          return ctx.internalServerError(new PaymentUnavailableError().publicMessage);
        }
      },

      async stripeWebhook(ctx) {
        const webhookSecret = String(process.env.STRIPE_WEBHOOK_SECRET ?? '').trim();
        if (!webhookSecret) {
          return ctx.internalServerError('STRIPE_WEBHOOK_SECRET nao configurada.');
        }

        const stripeSignature = getSingleHeaderValue(
          ctx.request.headers['stripe-signature'],
        );
        if (!stripeSignature) {
          return ctx.badRequest('Header stripe-signature ausente.');
        }

        const rawBody = getWebhookRawBody(ctx);
        if (!rawBody) {
          return ctx.badRequest(
            'Corpo bruto nao disponivel. Configure includeUnparsed no body middleware.',
          );
        }

        let event: any;

        try {
          const stripe = getStripeClient();
          event = stripe.webhooks.constructEvent(
            rawBody,
            stripeSignature,
            webhookSecret,
          );
        } catch {
          return ctx.badRequest('Assinatura do webhook invalida.');
        }

        const store = strapi.store({ type: 'core', name: 'stripe-webhooks' });
        const eventId = String(event?.id ?? '').trim();

        if (eventId) {
          const alreadyProcessed = await store.get({ key: eventId });
          if (alreadyProcessed) {
            ctx.body = { received: true, duplicate: true };
            return;
          }
        }

        const service = strapi.service('api::pedido.pedido') as any;
        const result = await service.processStripeEvent(event);

        if (eventId) {
          await store.set({
            key: eventId,
            value: {
              processedAt: new Date().toISOString(),
              type: event?.type ?? null,
              result: {
                handled: Boolean(result?.handled),
                updated: Boolean(result?.updated),
                message: result?.message ?? null,
              },
            },
          });
        }

        ctx.body = {
          received: true,
          handled: Boolean(result?.handled),
          updated: Boolean(result?.updated),
        };
      },

      async me(ctx) {
        const user = ctx.state.user;
        if (!user) {
          return ctx.unauthorized('Autenticacao obrigatoria.');
        }

        const cliente = await getOrCreateClienteByUserId(strapi, user);

        const page = parsePositiveInt(ctx.query.page, 1);
        const pageSize = Math.min(parsePositiveInt(ctx.query.pageSize, 10), 50);
        const offset = (page - 1) * pageSize;

        const where = { cliente: { id: cliente.id } };

        const [data, total] = await Promise.all([
          strapi.db.query('api::pedido.pedido').findMany({
            where,
            orderBy: { createdAt: 'desc' },
            offset,
            limit: pageSize,
            select: [
              'id',
              'orderNumber',
              'status',
              'paymentStatus',
              'currency',
              'subtotal',
              'discountTotal',
              'shippingTotal',
              'total',
              'customerEmail',
              'createdAt',
              'updatedAt',
            ],
          }),
          strapi.db.query('api::pedido.pedido').count({ where }),
        ]);

        ctx.body = {
          data,
          meta: {
            pagination: {
              page,
              pageSize,
              pageCount: Math.max(Math.ceil(total / pageSize), 1),
              total,
            },
          },
        };
      },

      async meOne(ctx) {
        const user = ctx.state.user;
        if (!user) {
          return ctx.unauthorized('Autenticacao obrigatoria.');
        }

        const id = Number(ctx.params.id);
        if (!Number.isFinite(id)) {
          return ctx.badRequest('ID do pedido invalido.');
        }

        const cliente = await getOrCreateClienteByUserId(strapi, user);

        const pedido = await strapi.db.query('api::pedido.pedido').findOne({
          where: {
            id,
            cliente: { id: cliente.id },
          },
          populate: {
            coupon: { select: ['id', 'code'] },
            items: true,
          },
        });

        if (!pedido) {
          return ctx.notFound('Pedido nao encontrado.');
        }

        ctx.body = { data: pedido };
      },
  };
  },
);
