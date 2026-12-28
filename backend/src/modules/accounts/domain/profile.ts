import type { FieldErrors } from './field-errors';

export const BRAZILIAN_STATES: readonly string[] = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
];

export interface ShippingAddress {
  zipcode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface CustomerProfile {
  fullName: string;
  phone: string;
  cpf: string;
  shippingAddress: ShippingAddress | null;
}

export type ProfileField =
  | 'fullName'
  | 'phone'
  | 'cpf'
  | 'shippingAddress'
  | 'zipcode'
  | 'street'
  | 'number'
  | 'neighborhood'
  | 'city'
  | 'state';

export type ProfileValidation =
  | { ok: true; profile: CustomerProfile }
  | { ok: false; errors: FieldErrors<ProfileField> };

type Source = Record<string, unknown>;

function asObject(value: unknown): Source | null {
  return value && typeof value === 'object' ? (value as Source) : null;
}

function text(source: Source, key: string): string {
  const value = source[key];
  return typeof value === 'string' ? value.trim() : '';
}

function digits(value: string): string {
  return value.replace(/\D/g, '');
}

function checkDigit(base: string): number {
  const weightStart = base.length + 1;
  const sum = [...base].reduce((total, digit, index) => total + Number(digit) * (weightStart - index), 0);
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

function isValidCpf(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  return checkDigit(cpf.slice(0, 9)) === Number(cpf[9]) && checkDigit(cpf.slice(0, 10)) === Number(cpf[10]);
}

const REQUIRED_ADDRESS_FIELDS = ['street', 'number', 'neighborhood', 'city'] as const;

function validateAddress(raw: unknown, errors: FieldErrors<ProfileField>): ShippingAddress | null {
  const source = asObject(raw);
  if (!source) {
    errors.shippingAddress = 'required';
    return null;
  }

  const address: ShippingAddress = {
    zipcode: digits(text(source, 'zipcode')),
    street: text(source, 'street'),
    number: text(source, 'number'),
    complement: text(source, 'complement'),
    neighborhood: text(source, 'neighborhood'),
    city: text(source, 'city'),
    state: text(source, 'state').toUpperCase(),
  };

  if (!text(source, 'zipcode')) errors.zipcode = 'required';
  else if (address.zipcode.length !== 8) errors.zipcode = 'invalid_zipcode';
  for (const field of REQUIRED_ADDRESS_FIELDS) {
    if (!address[field]) errors[field] = 'required';
  }
  if (!address.state) errors.state = 'required';
  else if (!BRAZILIAN_STATES.includes(address.state)) errors.state = 'invalid_state';

  return address;
}

export function validateProfile(input: unknown): ProfileValidation {
  const source = asObject(input) ?? {};
  const errors: FieldErrors<ProfileField> = {};

  const fullName = text(source, 'fullName');
  if (!fullName) errors.fullName = 'required';

  const rawPhone = text(source, 'phone');
  const phone = digits(rawPhone);
  if (!rawPhone) errors.phone = 'required';
  else if (phone.length !== 10 && phone.length !== 11) errors.phone = 'invalid_phone';

  const rawCpf = text(source, 'cpf');
  const cpf = digits(rawCpf);
  if (!rawCpf) errors.cpf = 'required';
  else if (!isValidCpf(cpf)) errors.cpf = 'invalid_cpf';

  const shippingAddress = validateAddress(source.shippingAddress, errors);

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, profile: { fullName, phone, cpf, shippingAddress } };
}
