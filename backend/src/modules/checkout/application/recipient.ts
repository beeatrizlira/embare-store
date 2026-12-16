import { InvalidCheckoutInputError } from '../domain/errors';
import type { Recipient } from './ports';

const REQUIRED_FIELDS = [
  'name',
  'cpf',
  'email',
  'phone',
  'zipcode',
  'street',
  'number',
  'neighborhood',
  'city',
  'state',
] as const;

const MAX_TEXT_LENGTH = 120;

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function digits(value: unknown): string {
  return text(value).replace(/\D/g, '');
}

export function normalizeEmail(value: unknown): string {
  return text(value).toLowerCase();
}

export function normalizeRecipient(value: unknown, fallbackEmail: string): Recipient {
  const source =
    value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const field = (name: string) => text(source[name]).slice(0, MAX_TEXT_LENGTH);

  const recipient: Recipient = {
    name: field('name'),
    cpf: digits(source.cpf).slice(0, 11),
    email: normalizeEmail(source.email) || fallbackEmail,
    phone: digits(source.phone).slice(0, 13),
    zipcode: digits(source.zipcode).slice(0, 8),
    street: field('street'),
    number: field('number'),
    complement: field('complement'),
    neighborhood: field('neighborhood'),
    city: field('city'),
    state: field('state').toUpperCase().slice(0, 2),
  };

  if (REQUIRED_FIELDS.some((name) => !recipient[name])) {
    throw new InvalidCheckoutInputError(
      'Preencha nome, CPF, telefone, e-mail e o endereco completo para a entrega.',
    );
  }

  return recipient;
}
