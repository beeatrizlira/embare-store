import { normalizeEmail } from '../domain/credentials';
import { InvalidCredentialsError, NotConfirmedError } from './errors';
import type { SessionTokens, UserAccounts } from './ports';

export interface LogInDeps {
  users: UserAccounts;
  sessions: SessionTokens;
}

export interface LogInInput {
  email?: unknown;
  password?: unknown;
}

export class LogIn {
  constructor(private readonly deps: LogInDeps) {}

  async execute(input: LogInInput): Promise<{ jwt: string }> {
    const email = normalizeEmail(input.email);
    const password = input.password;
    if (!email || typeof password !== 'string' || password === '') throw new InvalidCredentialsError();

    const user = await this.deps.users.findByEmail(email);
    if (!user || user.blocked || !(await this.deps.users.verifyPassword(user.id, password))) {
      throw new InvalidCredentialsError();
    }
    if (!user.confirmed) throw new NotConfirmedError();
    return { jwt: this.deps.sessions.issue(user.id) };
  }
}
