const RATE_LIMIT = { name: 'plugin::users-permissions.rateLimit', config: { interval: { min: 5 }, max: 5 } };

const publicRoute = (path: string, handler: string) => ({
  method: 'POST',
  path,
  handler,
  config: { auth: false, middlewares: [RATE_LIMIT] },
});

export default {
  routes: [
    publicRoute('/conta/cadastro', 'conta.register'),
    publicRoute('/conta/confirmar', 'conta.confirm'),
    publicRoute('/conta/reenviar-confirmacao', 'conta.resendConfirmation'),
    publicRoute('/conta/entrar', 'conta.logIn'),
    publicRoute('/conta/esqueci-senha', 'conta.forgotPassword'),
    publicRoute('/conta/nova-senha', 'conta.resetPassword'),
    {
      method: 'POST',
      path: '/conta/trocar-senha',
      handler: 'conta.changePassword',
    },
    {
      method: 'POST',
      path: '/conta/excluir',
      handler: 'conta.deleteAccount',
      config: { middlewares: [RATE_LIMIT] },
    },
  ],
};
