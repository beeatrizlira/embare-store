import { WrongPasswordError } from './errors';
import type { Logger, UserAccounts } from './ports';

export interface DeleteAccountDeps {
  users: UserAccounts;
  logger: Logger;
}

export interface DeleteAccountInput {
  userId: number;
  password?: unknown;
}

export class DeleteAccount {
  constructor(private readonly deps: DeleteAccountDeps) {}

  async execute({ userId, password }: DeleteAccountInput): Promise<void> {
    if (typeof password !== 'string' || password === '' || !(await this.deps.users.verifyPassword(userId, password))) {
      throw new WrongPasswordError();
    }
    await this.deps.users.deleteWithProfile(userId);
    this.deps.logger.info(`[conta] conta ${userId} excluída`);
  }
}
