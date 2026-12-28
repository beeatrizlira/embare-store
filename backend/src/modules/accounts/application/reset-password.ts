import { validateNewPassword } from '../domain/credentials';
import { validLinkHash, type LinkTokenDeps } from './account-email';
import { InvalidLinkError, ValidationFailedError } from './errors';
import type { UserAccounts } from './ports';

export const RESET_MAX_AGE_SECONDS = 3600;

export interface ResetPasswordDeps extends LinkTokenDeps {
  users: UserAccounts;
}

export interface ResetPasswordInput {
  code?: unknown;
  password?: unknown;
  passwordConfirmation?: unknown;
}

export class ResetPassword {
  constructor(private readonly deps: ResetPasswordDeps) {}

  async execute(input: ResetPasswordInput): Promise<void> {
    const errors = validateNewPassword(input.password, input.passwordConfirmation);
    if (Object.keys(errors).length > 0) throw new ValidationFailedError(errors);

    const hash = validLinkHash(this.deps, input.code, RESET_MAX_AGE_SECONDS);
    const user = hash ? await this.deps.users.findByResetHash(hash) : null;
    if (!user) throw new InvalidLinkError();
    await this.deps.users.update(user.id, { password: input.password as string, resetTokenHash: null });
  }
}
