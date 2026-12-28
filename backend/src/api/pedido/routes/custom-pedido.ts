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
      path: '/checkout/status/:token',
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
      path: '/asaas/webhook',
      handler: 'pedido.asaasWebhook',
      config: {
        auth: false,
      },
    },
    {
      method: 'GET',
      path: '/me/pedidos',
      handler: 'pedido.me',
    },
    {
      method: 'GET',
      path: '/me/pedidos/:orderNumber',
      handler: 'pedido.meOne',
    },
  ],
};
