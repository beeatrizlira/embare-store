import type { AttemptSubject } from '../../../modules/accounts/infrastructure/http/attempt-limit';

const attemptLimit = (subject: AttemptSubject) => ({ name: 'api::conta.attempt-limit', config: { subject } });

const publicRoute = (path: string, handler: string, subject: AttemptSubject) => ({
  method: 'POST',
  path,
  handler,
  config: { auth: false, middlewares: [attemptLimit(subject)] },
});

export default {
  routes: [
    publicRoute('/conta/cadastro', 'conta.register', 'email'),
    publicRoute('/conta/confirmar', 'conta.confirm', 'confirmation'),
    publicRoute('/conta/reenviar-confirmacao', 'conta.resendConfirmation', 'email'),
    publicRoute('/conta/entrar', 'conta.logIn', 'email'),
    publicRoute('/conta/esqueci-senha', 'conta.forgotPassword', 'email'),
    publicRoute('/conta/nova-senha', 'conta.resetPassword', 'code'),
    {
      method: 'POST',
      path: '/conta/trocar-senha',
      handler: 'conta.changePassword',
    },
    {
      method: 'POST',
      path: '/conta/excluir',
      handler: 'conta.deleteAccount',
      config: { middlewares: [attemptLimit('user')] },
    },
  ],
};
