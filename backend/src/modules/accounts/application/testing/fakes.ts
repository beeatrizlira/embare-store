import { createHash } from 'node:crypto';
import { CpfTakenError, EmailTakenError } from '../errors';
import {
  EmailSendError,
  type AccountUser,
  type AccountUserChange,
  type Clock,
  type CustomerOrders,
  type CustomerProfiles,
  type EmailMessage,
  type EmailSender,
  type OrderOwner,
  type Secrets,
  type SessionTokens,
  type StoredProfile,
  type UserAccounts,
} from '../ports';
import {
  toOrderDetail,
  toOrderSummary,
  type CustomerOrderDetail,
  type CustomerOrderRow,
  type CustomerOrderSummary,
} from '../../domain/customer-order-view';
import type { CustomerProfile } from '../../domain/profile';

export { FakeLogger } from '../../../order-emails/application/testing/fakes';

export interface FakeUserRecord extends AccountUser {
  password: string;
  confirmationTokenHash: string | null;
  resetTokenHash: string | null;
}

const publicUser = ({ id, email, confirmed, blocked }: FakeUserRecord): AccountUser => ({ id, email, confirmed, blocked });

export interface FakeOrderRecord {
  userId: number | null;
  customerEmail: string;
  row: CustomerOrderRow;
}

export interface FakeAccountLinks {
  profiles?: FakeCustomerProfiles;
  orders?: FakeOrderRecord[];
}

export class FakeUserAccounts implements UserAccounts {
  readonly records: FakeUserRecord[] = [];
  readonly created: Array<Record<string, unknown>> = [];
  readonly deleted: number[] = [];
  private nextId = 1;

  constructor(private readonly links: FakeAccountLinks = {}) {}

  add(user: Partial<FakeUserRecord> & { email: string }): FakeUserRecord {
    const record: FakeUserRecord = {
      id: this.nextId++,
      password: 'senha-atual-1',
      confirmed: true,
      blocked: false,
      confirmationTokenHash: null,
      resetTokenHash: null,
      ...user,
    };
    this.records.push(record);
    return record;
  }

  get(id: number): FakeUserRecord | undefined {
    return this.records.find((record) => record.id === id);
  }

  async findByEmail(email: string): Promise<AccountUser | null> {
    const record = this.records.find((user) => user.email === email);
    return record ? publicUser(record) : null;
  }

  async create(input: { email: string; password: string; confirmationTokenHash: string }): Promise<AccountUser> {
    this.created.push({ ...input });
    if (this.records.some((user) => user.email === input.email)) throw new EmailTakenError();
    return publicUser(this.add({ ...input, confirmed: false, blocked: false }));
  }

  async findByConfirmationHash(hash: string): Promise<AccountUser | null> {
    const record = this.records.find((user) => user.confirmationTokenHash === hash);
    return record ? publicUser(record) : null;
  }

  async findByResetHash(hash: string): Promise<AccountUser | null> {
    const record = this.records.find((user) => user.resetTokenHash === hash);
    return record ? publicUser(record) : null;
  }

  async update(id: number, change: AccountUserChange): Promise<void> {
    const record = this.get(id);
    if (record) Object.assign(record, change);
  }

  async verifyPassword(id: number, password: string): Promise<boolean> {
    return this.get(id)?.password === password;
  }

  async deleteWithProfile(id: number): Promise<void> {
    const index = this.records.findIndex((record) => record.id === id);
    if (index >= 0) this.records.splice(index, 1);
    this.links.profiles?.profiles.delete(id);
    for (const order of this.links.orders ?? []) {
      if (order.userId === id) order.userId = null;
    }
    this.deleted.push(id);
  }
}

const EMPTY_PROFILE: StoredProfile = { fullName: '', phone: '', cpf: '', shippingAddress: null };

export class FakeCustomerProfiles implements CustomerProfiles {
  readonly profiles = new Map<number, StoredProfile>();

  async createForUser(userId: number, fullName: string): Promise<void> {
    this.profiles.set(userId, { ...EMPTY_PROFILE, fullName });
  }

  async get(userId: number): Promise<StoredProfile> {
    if (!this.profiles.has(userId)) this.profiles.set(userId, { ...EMPTY_PROFILE });
    return this.profiles.get(userId) as StoredProfile;
  }

  async save(userId: number, profile: CustomerProfile): Promise<void> {
    const cpfTaken = [...this.profiles].some(([owner, stored]) => owner !== userId && stored.cpf !== '' && stored.cpf === profile.cpf);
    if (cpfTaken) throw new CpfTakenError();
    this.profiles.set(userId, profile);
  }
}

export class FakeEmailSender implements EmailSender {
  readonly sent: EmailMessage[] = [];
  private failure: unknown = null;

  failWith(error: unknown = new EmailSendError(500)): void {
    this.failure = error;
  }

  async send(message: EmailMessage): Promise<void> {
    if (this.failure) throw this.failure;
    this.sent.push(message);
  }
}

export class FakeSessionTokens implements SessionTokens {
  readonly issued: number[] = [];

  issue(userId: number): string {
    this.issued.push(userId);
    return `jwt-da-conta-${userId}`;
  }
}

export const fakeSha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

export class FakeSecrets implements Secrets {
  private counter = 0;

  randomHex(bytes: number): string {
    this.counter += 1;
    return this.counter.toString(16).padStart(bytes * 2, 'c');
  }

  sha256(text: string): string {
    return fakeSha256(text);
  }
}

export class FakeClock implements Clock {
  constructor(private current: Date = new Date('2026-12-28T12:00:00.000Z')) {}

  now(): Date {
    return new Date(this.current);
  }

  advance(seconds: number): void {
    this.current = new Date(this.current.getTime() + seconds * 1000);
  }
}

export class FakeCustomerOrders implements CustomerOrders {
  readonly calls: Array<{ owner: OrderOwner; page?: number; pageSize?: number; orderNumber?: string }> = [];

  constructor(readonly records: FakeOrderRecord[] = []) {}

  private owned(owner: OrderOwner): FakeOrderRecord[] {
    return this.records.filter(
      (record) =>
        record.userId === owner.userId || (record.userId === null && record.customerEmail.toLowerCase() === owner.email),
    );
  }

  async list(owner: OrderOwner, page: number, pageSize: number): Promise<{ rows: CustomerOrderSummary[]; total: number }> {
    this.calls.push({ owner, page, pageSize });
    const owned = this.owned(owner).sort(
      (a, b) => new Date(b.row.createdAt as string).getTime() - new Date(a.row.createdAt as string).getTime(),
    );
    const offset = (page - 1) * pageSize;
    return { rows: owned.slice(offset, offset + pageSize).map((record) => toOrderSummary(record.row)), total: owned.length };
  }

  async findByNumber(owner: OrderOwner, orderNumber: string): Promise<CustomerOrderDetail | null> {
    this.calls.push({ owner, orderNumber });
    const record = this.owned(owner).find((candidate) => candidate.row.orderNumber === orderNumber);
    return record ? toOrderDetail(record.row) : null;
  }
}
