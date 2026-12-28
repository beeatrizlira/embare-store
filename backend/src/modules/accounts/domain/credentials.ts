import type { FieldErrorCode, FieldErrors } from './field-errors';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface RegistrationInput {
  name: unknown;
  email: unknown;
  password: unknown;
}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  return EMAIL_FORMAT.test(email) ? email : null;
}

function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length;
}

function passwordError(password: unknown): FieldErrorCode | null {
  if (typeof password !== 'string' || password === '') return 'required';
  if (password.length < PASSWORD_MIN_LENGTH) return 'password_too_short';
  if (password.length > PASSWORD_MAX_LENGTH || utf8Length(password) > PASSWORD_MAX_LENGTH) return 'password_too_long';
  return null;
}

function isBlank(value: unknown): boolean {
  return typeof value !== 'string' || value.trim() === '';
}

export function validateRegistration(input: RegistrationInput): FieldErrors<'name' | 'email' | 'password'> {
  const errors: FieldErrors<'name' | 'email' | 'password'> = {};
  if (isBlank(input.name)) errors.name = 'required';
  if (isBlank(input.email)) errors.email = 'required';
  else if (!normalizeEmail(input.email)) errors.email = 'invalid_email';
  const password = passwordError(input.password);
  if (password) errors.password = password;
  return errors;
}

export function validateNewPassword(
  password: unknown,
  confirmation: unknown,
): FieldErrors<'password' | 'passwordConfirmation'> {
  const errors: FieldErrors<'password' | 'passwordConfirmation'> = {};
  const passwordCode = passwordError(password);
  if (passwordCode) errors.password = passwordCode;
  if (typeof confirmation !== 'string' || confirmation === '') errors.passwordConfirmation = 'required';
  else if (confirmation !== password) errors.passwordConfirmation = 'passwords_differ';
  return errors;
}
