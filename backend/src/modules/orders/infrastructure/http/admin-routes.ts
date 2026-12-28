import type { Core } from '@strapi/strapi';
import {
  ActionNotAllowedError,
  InvalidOrderInputError,
  LabelCanceledError,
  LabelDataMissingError,
  LabelFailedError,
  LabelInProgressError,
  OrderChangedError,
  OrderNotFoundError,
} from '../../domain/errors';
import { adminDisplayName, type StatusAction } from '../../application/change-order-status';
import type { AdminActor } from '../../application/ports';
import { buildOrdersModule } from '../container';

const ORDER_UID = 'api::pedido.pedido';

export const ORDERS_ADMIN_PREFIX = '/pedidos-admin';

interface HttpContext {
  params: Record<string, string>;
  query: Record<string, unknown>;
  body: unknown;
  request: { body?: unknown };
  state: { user?: { id: number; firstname?: string | null; lastname?: string | null; email?: string | null } };
  notFound(message: string): void;
  badRequest(message: string): void;
  conflict(message: string): void;
  unprocessableEntity(message: string): void;
  badGateway(message: string): void;
}

const permission = (action: string) => ({
  name: 'admin::hasPermissions',
  config: { actions: [[action, ORDER_UID]] },
});

const CAN_READ = permission('plugin::content-manager.explorer.read');
const CAN_UPDATE = permission('plugin::content-manager.explorer.update');

const STATUS_ROUTES: Array<[string, StatusAction]> = [
  ['ship', 'ship'],
  ['deliver', 'deliver'],
  ['cancel', 'cancel'],
  ['review', 'markReviewed'],
];

function actorOf(ctx: HttpContext): AdminActor {
  const user = ctx.state.user;
  if (!user) throw new Error('rota de admin sem usuário autenticado');
  return { id: user.id, name: adminDisplayName(user) };
}

function trackingCodeOf(ctx: HttpContext): unknown {
  const body = ctx.request.body;
  return body && typeof body === 'object' ? (body as { trackingCode?: unknown }).trackingCode : undefined;
}

function orderIdOf(ctx: HttpContext): number {
  const raw = ctx.params.id ?? '';
  const id = /^\d+$/.test(raw) ? Number(raw) : 0;
  if (id < 1) throw new OrderNotFoundError();
  return id;
}

function respondWithError(ctx: HttpContext, error: unknown): void {
  if (error instanceof OrderNotFoundError) return ctx.notFound(error.publicMessage);
  if (error instanceof InvalidOrderInputError) return ctx.badRequest(error.publicMessage);
  if (
    error instanceof ActionNotAllowedError ||
    error instanceof OrderChangedError ||
    error instanceof LabelInProgressError ||
    error instanceof LabelCanceledError
  ) {
    return ctx.conflict(error.publicMessage);
  }
  if (error instanceof LabelDataMissingError) return ctx.unprocessableEntity(error.publicMessage);
  if (error instanceof LabelFailedError) return ctx.badGateway(error.publicMessage);
  throw error;
}

function handle(work: (ctx: HttpContext) => Promise<Record<string, unknown>>): Core.MiddlewareHandler {
  return async (context) => {
    const ctx = context as unknown as HttpContext;
    try {
      ctx.body = await work(ctx);
    } catch (error) {
      respondWithError(ctx, error);
    }
  };
}

export function ordersAdminRouter(strapi: Core.Strapi): Core.Router {
  const orders = buildOrdersModule(strapi);

  return {
    type: 'admin',
    prefix: ORDERS_ADMIN_PREFIX,
    routes: [
      {
        method: 'GET',
        path: '/orders',
        handler: handle(async (ctx) => {
          const result = await orders.listOrders.execute(ctx.query);
          return { data: result.items, meta: { pagination: result.pagination } };
        }),
        config: { policies: [CAN_READ] },
        info: {},
      },
      {
        method: 'GET',
        path: '/orders/:id',
        handler: handle(async (ctx) => ({ data: await orders.getOrderDetail.execute(orderIdOf(ctx)) })),
        config: { policies: [CAN_READ] },
        info: {},
      },
      {
        method: 'POST',
        path: '/orders/:id/label',
        handler: handle(async (ctx) => ({ data: await orders.generateLabel.execute(orderIdOf(ctx), actorOf(ctx)) })),
        config: { policies: [CAN_UPDATE] },
        info: {},
      },
      ...STATUS_ROUTES.map(([path, action]) => ({
        method: 'POST' as const,
        path: `/orders/:id/${path}`,
        handler: handle(async (ctx) => ({
          data: await orders.changeOrderStatus.execute({
            orderId: orderIdOf(ctx),
            action,
            trackingCode: action === 'ship' ? trackingCodeOf(ctx) : undefined,
            actor: actorOf(ctx),
          }),
        })),
        config: { policies: [CAN_UPDATE] },
        info: {},
      })),
    ],
  };
}
