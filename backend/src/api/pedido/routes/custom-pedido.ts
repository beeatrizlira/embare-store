export default {
  routes: [
    {
      method: 'POST',
      path: '/checkout/session',
      handler: 'pedido.createCheckoutSession',
      config: {
        auth: false,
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
