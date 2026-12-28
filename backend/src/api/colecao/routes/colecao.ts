export default {
  routes: [
    {
      method: 'GET',
      path: '/colecoes',
      handler: 'colecao.listPublished',
      config: {
        auth: false,
        middlewares: [
          { name: 'global::rate-limit', config: { max: 120, windowMs: 60_000, scope: 'colecoes' } },
        ],
      },
    },
    {
      method: 'GET',
      path: '/colecoes/:slug',
      handler: 'colecao.findBySlug',
      config: {
        auth: false,
      },
    },
  ],
};
