import type { FieldErrors } from '../domain/field-errors';

export class AccountError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = new.target.name;
  }
}

export class ValidationFailedError extends AccountError {
  constructor(readonly fields: FieldErrors) {
    super('validation');
  }
}

export class EmailTakenError extends AccountError {
  constructor() {
    super('email_taken');
  }
}

export class InvalidLinkError extends AccountError {
  constructor() {
    super('invalid_link');
  }
}

export class InvalidCredentialsError extends AccountError {
  constructor() {
    super('invalid_credentials');
  }
}

export class NotConfirmedError extends AccountError {
  constructor() {
    super('not_confirmed');
  }
}

export class WrongPasswordError extends AccountError {
  constructor() {
    super('wrong_password');
  }
}

export class SamePasswordError extends AccountError {
  constructor() {
    super('same_password');
  }
}

export class CpfTakenError extends AccountError {
  constructor() {
    super('cpf_taken');
  }
}

export class NotFoundError extends AccountError {
  constructor() {
    super('not_found');
  }
}
