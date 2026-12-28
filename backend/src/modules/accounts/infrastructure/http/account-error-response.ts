import { AccountError, ValidationFailedError } from '../../application/errors';

const STATUS_BY_CODE: Record<string, number> = {
  validation: 400,
  invalid_link: 400,
  same_password: 400,
  invalid_credentials: 401,
  wrong_password: 401,
  not_confirmed: 403,
  not_found: 404,
  email_taken: 409,
  cpf_taken: 409,
};

export interface ResponseContext {
  status: number;
  body: unknown;
}

export function respondWithAccountError(ctx: ResponseContext, error: unknown): void {
  if (!(error instanceof AccountError) || !(error.code in STATUS_BY_CODE)) throw error;
  ctx.status = STATUS_BY_CODE[error.code];
  ctx.body = {
    error: error instanceof ValidationFailedError ? { code: error.code, fields: error.fields } : { code: error.code },
  };
}
