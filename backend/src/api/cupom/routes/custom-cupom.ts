export default {
  routes: [
    {
      method: 'POST',
      path: '/cupons/validar',
      handler: 'cupom.validate',
      config: {
        auth: false,
      },
    },
  ],
};
