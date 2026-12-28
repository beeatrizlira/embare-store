import { buildConfirmationEmail } from '../domain/account-emails';
import { normalizeEmail, validateRegistration } from '../domain/credentials';
import { issueLinkToken, sendAccountEmail, type AccountEmailDeps, type LinkTokenDeps } from './account-email';
import { ValidationFailedError } from './errors';
import type { CustomerProfiles, UserAccounts } from './ports';

export interface RegisterAccountDeps extends AccountEmailDeps, LinkTokenDeps {
  users: UserAccounts;
  profiles: CustomerProfiles;
}

export interface RegisterAccountInput {
  name?: unknown;
  email?: unknown;
  password?: unknown;
}

export function confirmationLink(storePublicUrl: string, token: string): string {
  return `${storePublicUrl}/confirmar-email?confirmation=${encodeURIComponent(token)}`;
}

export class RegisterAccount {
  constructor(private readonly deps: RegisterAccountDeps) {}

  async execute(input: RegisterAccountInput): Promise<{ email: string }> {
    const { name, email: rawEmail, password } = input;
    const errors = validateRegistration({ name, email: rawEmail, password });
    if (Object.keys(errors).length > 0) throw new ValidationFailedError(errors);

    const email = normalizeEmail(rawEmail) as string;
    const { token, hash } = issueLinkToken(this.deps);
    const user = await this.deps.users.create({ email, password: password as string, confirmationTokenHash: hash });
    await this.deps.profiles.createForUser(user.id, (name as string).trim());

    const link = confirmationLink(this.deps.config.storePublicUrl, token);
    await sendAccountEmail(this.deps, user.id, 'confirmação', email, buildConfirmationEmail({ link }));
    return { email };
  }
}
