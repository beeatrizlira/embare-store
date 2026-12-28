import { fieldMessage } from './messages';

export type FormErrors = Record<string, string>;

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 72;

function emailCode(email: string): string | null {
  if (email.trim() === '') return 'required';
  return EMAIL_FORMAT.test(email.trim()) ? null : 'invalid_email';
}

function passwordCode(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return 'password_too_short';
  if (password.length > PASSWORD_MAX_LENGTH || new TextEncoder().encode(password).length > PASSWORD_MAX_LENGTH) {
    return 'password_too_long';
  }
  return null;
}

export function toFieldMessages(codes: Record<string, string | null>): FormErrors {
  return Object.fromEntries(
    Object.entries(codes)
      .filter((entry): entry is [string, string] => entry[1] !== null)
      .map(([field, code]) => [field, fieldMessage(field, code)]),
  );
}

export function validateEmail(email: string): FormErrors {
  return toFieldMessages({ email: emailCode(email) });
}

export function validateRegistration(input: { name: string; email: string; password: string }): FormErrors {
  return toFieldMessages({
    name: input.name.trim() === '' ? 'required' : null,
    email: emailCode(input.email),
    password: passwordCode(input.password),
  });
}

export function validateNewPassword(password: string, passwordConfirmation: string): FormErrors {
  return toFieldMessages({
    password: passwordCode(password),
    passwordConfirmation: passwordConfirmation === password ? null : 'passwords_differ',
  });
}

export function hasErrors(errors: FormErrors): boolean {
  return Object.keys(errors).length > 0;
}

export interface ProfileFormValues {
  fullName: string;
  cpf: string;
  phone: string;
  zipcode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

function minLengthCode(value: string, min: number): string | null {
  return value.trim().length >= min ? null : 'required';
}

export function validateProfile(values: ProfileFormValues, isValidCpf: (cpf: string) => boolean): FormErrors {
  const phoneDigits = values.phone.replace(/\D/g, '').length;
  return toFieldMessages({
    fullName: minLengthCode(values.fullName, 3),
    cpf: isValidCpf(values.cpf) ? null : 'invalid_cpf',
    phone: phoneDigits === 10 || phoneDigits === 11 ? null : 'invalid_phone',
    zipcode: values.zipcode.replace(/\D/g, '').length === 8 ? null : 'invalid_zipcode',
    street: minLengthCode(values.street, 2),
    number: minLengthCode(values.number, 1),
    neighborhood: minLengthCode(values.neighborhood, 2),
    city: minLengthCode(values.city, 2),
    state: /^[A-Z]{2}$/i.test(values.state.trim()) ? null : 'invalid_state',
  });
}
