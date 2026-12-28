import { validateNewPassword } from '../domain/credentials';
import { SamePasswordError, ValidationFailedError, WrongPasswordError } from './errors';
import type { SessionTokens, UserAccounts } from './ports';

export interface ChangePasswordDeps {
  users: UserAccounts;
  sessions: SessionTokens;
}

export interface ChangePasswordInput {
  userId: number;
  currentPassword?: unknown;
  password?: unknown;
  passwordConfirmation?: unknown;
}

export class ChangePassword {
  constructor(private readonly deps: ChangePasswordDeps) {}

  async execute(input: ChangePasswordInput): Promise<{ jwt: string }> {
    const errors = validateNewPassword(input.password, input.passwordConfirmation);
    if (Object.keys(errors).length > 0) throw new ValidationFailedError(errors);

    const current = input.currentPassword;
    if (typeof current !== 'string' || current === '' || !(await this.deps.users.verifyPassword(input.userId, current))) {
      throw new WrongPasswordError();
    }
    if (input.password === current) throw new SamePasswordError();

    await this.deps.users.update(input.userId, { password: input.password as string });
    return { jwt: this.deps.sessions.issue(input.userId) };
  }
}
