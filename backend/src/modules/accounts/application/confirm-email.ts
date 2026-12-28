import { validLinkHash, type LinkTokenDeps } from './account-email';
import { InvalidLinkError } from './errors';
import type { UserAccounts } from './ports';

export const CONFIRMATION_MAX_AGE_SECONDS = 7 * 24 * 3600;

export interface ConfirmEmailDeps extends LinkTokenDeps {
  users: UserAccounts;
}

export class ConfirmEmail {
  constructor(private readonly deps: ConfirmEmailDeps) {}

  async execute(token: unknown): Promise<void> {
    const hash = validLinkHash(this.deps, token, CONFIRMATION_MAX_AGE_SECONDS);
    const user = hash ? await this.deps.users.findByConfirmationHash(hash) : null;
    if (!user) throw new InvalidLinkError();
    await this.deps.users.update(user.id, { confirmed: true, confirmationTokenHash: null });
  }
}
