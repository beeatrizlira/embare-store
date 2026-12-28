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
