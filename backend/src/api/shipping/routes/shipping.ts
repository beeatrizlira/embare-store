export default {
  routes: [
    {
      method: 'POST',
      path: '/shipping/calculate',
      handler: 'shipping.calculate',
      config: {
        // Rota pública: qualquer cliente pode calcular frete antes de se autenticar
        auth: false,
        policies: [],
        middlewares: [],
      },
    },
  ],
};
