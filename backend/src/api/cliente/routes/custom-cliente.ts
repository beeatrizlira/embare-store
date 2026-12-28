export default {
  routes: [
    {
      method: 'GET',
      path: '/clientes/me',
      handler: 'cliente.me',
    },
    {
      method: 'PUT',
      path: '/clientes/me',
      handler: 'cliente.updateMe',
    },
  ],
};
