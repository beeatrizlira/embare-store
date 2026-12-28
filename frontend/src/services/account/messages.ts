export type MessageContext = 'confirmation' | 'reset' | 'changePassword' | 'deleteAccount';

export const GENERIC_ERROR_MESSAGE = 'Não foi possível concluir agora. Tente de novo.';
export const GENERIC_FIELD_MESSAGE = 'Confira este campo.';
export const RESEND_CONFIRMATION_MESSAGE = 'Se houver uma conta pendente com este e-mail, enviamos um novo link.';
export const PASSWORD_RESET_REQUESTED_MESSAGE =
  'Se houver uma conta com este e-mail, enviamos um link para criar uma nova senha.';

const ERROR_MESSAGES: Record<string, string> = {
  email_taken: 'Já existe uma conta com este e-mail.',
  invalid_credentials: 'E-mail ou senha incorretos.',
  not_confirmed: 'Confirme seu e-mail para entrar.',
  rate_limited: 'Muitas tentativas. Tente de novo em alguns minutos.',
  same_password: 'A nova senha precisa ser diferente da atual.',
  cpf_taken: 'Este CPF já está em outra conta.',
  not_found: 'Pedido não encontrado.',
  unavailable: 'Não foi possível falar com a loja agora. Tente de novo.',
};

const CONTEXT_MESSAGES: Record<MessageContext, Record<string, string>> = {
  confirmation: { invalid_link: 'Link de confirmação inválido ou já usado.' },
  reset: { invalid_link: 'Link inválido ou já usado. Peça um novo.' },
  changePassword: { wrong_password: 'Senha atual incorreta.' },
  deleteAccount: { wrong_password: 'Senha incorreta.' },
};

const PROFILE_FIELD_MESSAGES: Record<string, string> = {
  fullName: 'Informe seu nome completo.',
  phone: 'Informe um telefone valido com DDD.',
  cpf: 'Informe um CPF valido.',
  zipcode: 'Informe um CEP valido.',
  street: 'Informe o logradouro.',
  number: 'Informe o numero.',
  neighborhood: 'Informe o bairro.',
  city: 'Informe a cidade.',
  state: 'Informe a UF com 2 letras.',
};

const FIELD_CODE_MESSAGES: Record<string, string> = {
  invalid_email: 'Informe um e-mail válido.',
  password_too_short: 'A senha precisa ter pelo menos 8 caracteres.',
  password_too_long: 'A senha pode ter no máximo 72 caracteres.',
  passwords_differ: 'As senhas não são iguais.',
};

const REQUIRED_MESSAGES: Record<string, string> = {
  name: 'Informe seu nome.',
  email: 'Informe um e-mail válido.',
};

export function errorMessage(code: string | undefined, context?: MessageContext): string {
  if (!code) return GENERIC_ERROR_MESSAGE;
  return (context && CONTEXT_MESSAGES[context][code]) || ERROR_MESSAGES[code] || GENERIC_ERROR_MESSAGE;
}

export function fieldMessage(field: string, code: string): string {
  return (
    PROFILE_FIELD_MESSAGES[field] ||
    FIELD_CODE_MESSAGES[code] ||
    (code === 'required' ? REQUIRED_MESSAGES[field] : undefined) ||
    GENERIC_FIELD_MESSAGE
  );
}
