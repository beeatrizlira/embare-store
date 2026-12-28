import { STORE_NAME, renderEmail, type EmailContent } from '../../order-emails/domain/order-email';

export function buildConfirmationEmail({ link }: { link: string }): EmailContent {
  return renderEmail({
    subject: `Confirme seu e-mail — ${STORE_NAME}`,
    intro: [
      'Olá!',
      `Recebemos o seu cadastro na ${STORE_NAME}. Para ativar sua conta, confirme seu e-mail pelo link abaixo.`,
      'O link vale por 7 dias. Se você não criou esta conta, ignore este e-mail.',
    ],
    sections: [],
    link: { label: 'Confirmar e-mail', url: link },
  });
}

export function buildPasswordResetEmail({ link }: { link: string }): EmailContent {
  return renderEmail({
    subject: `Criar nova senha — ${STORE_NAME}`,
    intro: [
      'Olá!',
      `Recebemos um pedido para criar uma nova senha na sua conta da ${STORE_NAME}.`,
      'O link vale por 1 hora. Se você não pediu uma nova senha, ignore este e-mail.',
    ],
    sections: [],
    link: { label: 'Criar nova senha', url: link },
  });
}
