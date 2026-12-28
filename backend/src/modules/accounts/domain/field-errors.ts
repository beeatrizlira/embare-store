export type FieldErrorCode =
  | 'required'
  | 'invalid_email'
  | 'password_too_short'
  | 'password_too_long'
  | 'passwords_differ'
  | 'invalid_cpf'
  | 'invalid_phone'
  | 'invalid_zipcode'
  | 'invalid_state';

export type FieldErrors<F extends string = string> = Partial<Record<F, FieldErrorCode>>;
