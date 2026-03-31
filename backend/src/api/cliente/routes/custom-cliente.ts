export default {
  routes: [
    {
      method: 'GET',
      path: '/clientes/me',
      handler: 'cliente.me',
      config: {
        auth: {
          scope: [],
        },
      },
    },
    {
      method: 'PUT',
      path: '/clientes/me',
      handler: 'cliente.updateMe',
      config: {
        auth: {
          scope: [],
        },
      },
    },
  ],
};
