export type FieldErrorCode = 'required' | 'invalid_email' | 'password_too_short' | 'password_too_long' | 'passwords_differ';

export type FieldErrors<F extends string = string> = Partial<Record<F, FieldErrorCode>>;
