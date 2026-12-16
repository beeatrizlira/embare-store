export default {
  routes: [
    {
      method: 'POST',
      path: '/cupons/validar',
      handler: 'cupom.validate',
      config: {
        auth: false,
        middlewares: [{ name: 'global::rate-limit', config: { max: 10, windowMs: 60_000 } }],
      },
    },
  ],
};
