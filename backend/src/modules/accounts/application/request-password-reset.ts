import { buildPasswordResetEmail } from '../domain/account-emails';
import { normalizeEmail } from '../domain/credentials';
import { issueLinkToken, sendAccountEmail, type AccountEmailDeps, type LinkTokenDeps } from './account-email';
import type { UserAccounts } from './ports';

export interface RequestPasswordResetDeps extends AccountEmailDeps, LinkTokenDeps {
  users: UserAccounts;
}

export class RequestPasswordReset {
  constructor(private readonly deps: RequestPasswordResetDeps) {}

  async execute(rawEmail: unknown): Promise<void> {
    const email = normalizeEmail(rawEmail);
    const user = email ? await this.deps.users.findByEmail(email) : null;
    if (!user || user.blocked) return;

    const { token, hash } = issueLinkToken(this.deps);
    await this.deps.users.update(user.id, { resetTokenHash: hash });
    const link = `${this.deps.config.storePublicUrl}/redefinir-senha?code=${encodeURIComponent(token)}`;
    await sendAccountEmail(this.deps, user.id, 'nova senha', user.email, buildPasswordResetEmail({ link }));
  }
}
