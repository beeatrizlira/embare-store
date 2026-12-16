export default {
  routes: [
    {
      method: 'POST',
      path: '/shipping/calculate',
      handler: 'shipping.calculate',
      config: {
        auth: false,
        middlewares: [{ name: 'global::rate-limit', config: { max: 30, windowMs: 60_000 } }],
      },
    },
  ],
};
