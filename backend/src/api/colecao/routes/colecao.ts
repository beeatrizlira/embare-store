export default {
  routes: [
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
