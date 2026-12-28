import type { Core } from '@strapi/strapi';
import { EmailTakenError } from '../../application/errors';
import type { AccountUser, AccountUserChange, UserAccounts } from '../../application/ports';

const USER_UID = 'plugin::users-permissions.user';
const ROLE_UID = 'plugin::users-permissions.role';
const CLIENTE_UID = 'api::cliente.cliente';
const USER_FIELDS = ['id', 'email', 'confirmed', 'blocked'];

type Row = Record<string, any>;

function toAccountUser(row: Row | null): AccountUser | null {
  if (!row) return null;
  return { id: row.id, email: row.email, confirmed: Boolean(row.confirmed), blocked: Boolean(row.blocked) };
}

export class StrapiUserAccounts implements UserAccounts {
  constructor(private readonly strapi: Core.Strapi) {}

  private users() {
    return this.strapi.plugin('users-permissions').service('user');
  }

  private findOne(where: Row): Promise<AccountUser | null> {
    return this.strapi.db.query(USER_UID).findOne({ where, select: USER_FIELDS }).then(toAccountUser);
  }

  findByEmail(email: string): Promise<AccountUser | null> {
    return this.findOne({ email: { $eqi: email } });
  }

  findByConfirmationHash(hash: string): Promise<AccountUser | null> {
    return this.findOne({ confirmationToken: hash });
  }

  findByResetHash(hash: string): Promise<AccountUser | null> {
    return this.findOne({ resetPasswordToken: hash });
  }

  async create(input: { email: string; password: string; confirmationTokenHash: string }): Promise<AccountUser> {
    let created!: AccountUser;
    await this.strapi.db.transaction(async ({ trx }) => {
      await this.strapi.db.connection.raw('SELECT pg_advisory_xact_lock(hashtext(?))', [`conta:${input.email}`]).transacting(trx);
      const taken = await this.strapi.db.query(USER_UID).count({
        where: { $or: [{ email: { $eqi: input.email } }, { username: { $eqi: input.email } }] },
      });
      if (taken > 0) throw new EmailTakenError();

      const role = await this.strapi.db.query(ROLE_UID).findOne({ where: { type: 'authenticated' }, select: ['id'] });
      const row = await this.users().add({
        username: input.email,
        email: input.email,
        password: input.password,
        provider: 'local',
        confirmed: false,
        blocked: false,
        confirmationToken: input.confirmationTokenHash,
        role: role.id,
      });
      created = toAccountUser(row) as AccountUser;
    });
    return created;
  }

  async update(id: number, change: AccountUserChange): Promise<void> {
    const data: Row = {};
    if (change.confirmed !== undefined) data.confirmed = change.confirmed;
    if (change.confirmationTokenHash !== undefined) data.confirmationToken = change.confirmationTokenHash;
    if (change.resetTokenHash !== undefined) data.resetPasswordToken = change.resetTokenHash;
    if (change.password !== undefined) data.password = change.password;
    await this.users().edit(id, data);
  }

  async verifyPassword(id: number, password: string): Promise<boolean> {
    const row = await this.strapi.db.query(USER_UID).findOne({ where: { id }, select: ['id', 'password'] });
    if (!row?.password) return false;
    return this.users().validatePassword(password, row.password);
  }

  async deleteWithProfile(id: number): Promise<void> {
    await this.strapi.db.transaction(async () => {
      const clientes = await this.strapi.db.query(CLIENTE_UID).findMany({ where: { user: { id } }, select: ['id'] });
      for (const cliente of clientes) {
        await this.strapi.db.query(CLIENTE_UID).delete({ where: { id: cliente.id } });
      }
      await this.users().remove({ id });
    });
  }
}
