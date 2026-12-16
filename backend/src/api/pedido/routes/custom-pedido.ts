export default {
  routes: [
    {
      method: 'POST',
      path: '/checkout/session',
      handler: 'pedido.createCheckoutSession',
      config: {
        auth: false,
        middlewares: [{ name: 'global::rate-limit', config: { max: 10, windowMs: 60_000 } }],
      },
    },
    {
      method: 'GET',
      path: '/checkout/status/:sessionId',
      handler: 'pedido.checkoutStatus',
      config: {
        auth: false,
        middlewares: [
          { name: 'global::rate-limit', config: { max: 60, windowMs: 60_000, scope: 'checkout-status' } },
        ],
      },
    },
    {
      method: 'POST',
      path: '/stripe/webhook',
      handler: 'pedido.stripeWebhook',
      config: {
        auth: false,
      },
    },
    {
      method: 'GET',
      path: '/me/pedidos',
      handler: 'pedido.me',
      config: {
        auth: {
          scope: [],
        },
      },
    },
    {
      method: 'GET',
      path: '/me/pedidos/:id',
      handler: 'pedido.meOne',
      config: {
        auth: {
          scope: [],
        },
      },
    },
  ],
};
