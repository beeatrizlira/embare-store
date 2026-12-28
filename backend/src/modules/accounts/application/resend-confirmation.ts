import { buildConfirmationEmail } from '../domain/account-emails';
import { normalizeEmail } from '../domain/credentials';
import { issueLinkToken, sendAccountEmail, type AccountEmailDeps, type LinkTokenDeps } from './account-email';
import type { UserAccounts } from './ports';
import { confirmationLink } from './register-account';

export interface ResendConfirmationDeps extends AccountEmailDeps, LinkTokenDeps {
  users: UserAccounts;
}

export class ResendConfirmation {
  constructor(private readonly deps: ResendConfirmationDeps) {}

  async execute(rawEmail: unknown): Promise<void> {
    const email = normalizeEmail(rawEmail);
    const user = email ? await this.deps.users.findByEmail(email) : null;
    if (!user || user.confirmed || user.blocked) return;

    const { token, hash } = issueLinkToken(this.deps);
    await this.deps.users.update(user.id, { confirmationTokenHash: hash });
    const link = confirmationLink(this.deps.config.storePublicUrl, token);
    await sendAccountEmail(this.deps, user.id, 'confirmação', user.email, buildConfirmationEmail({ link }));
  }
}
