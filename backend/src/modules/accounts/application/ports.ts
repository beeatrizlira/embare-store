import type { CustomerOrderDetail, CustomerOrderSummary } from '../domain/customer-order-view';
import type { CustomerProfile } from '../domain/profile';

export { EmailSendError } from '../../order-emails/application/ports';
export type { EmailMessage, EmailSender, Logger } from '../../order-emails/application/ports';

export class EmailDisabledError extends Error {
  constructor() {
    super('envio desligado');
    this.name = 'EmailDisabledError';
  }
}

export interface AccountUser {
  id: number;
  email: string;
  confirmed: boolean;
  blocked: boolean;
}

export interface AccountUserChange {
  confirmed?: true;
  confirmationTokenHash?: string | null;
  resetTokenHash?: string | null;
  password?: string;
}

export interface UserAccounts {
  findByEmail(email: string): Promise<AccountUser | null>;
  create(input: { email: string; password: string; confirmationTokenHash: string }): Promise<AccountUser>;
  findByConfirmationHash(hash: string): Promise<AccountUser | null>;
  findByResetHash(hash: string): Promise<AccountUser | null>;
  update(id: number, change: AccountUserChange): Promise<void>;
  verifyPassword(id: number, password: string): Promise<boolean>;
  deleteWithProfile(id: number): Promise<void>;
}

export type StoredProfile = CustomerProfile;

export interface CustomerProfiles {
  createForUser(userId: number, fullName: string): Promise<void>;
  get(userId: number): Promise<StoredProfile>;
  save(userId: number, profile: CustomerProfile): Promise<void>;
}

export interface OrderOwner {
  userId: number;
  email: string;
}

export interface CustomerOrders {
  list(owner: OrderOwner, page: number, pageSize: number): Promise<{ rows: CustomerOrderSummary[]; total: number }>;
  findByNumber(owner: OrderOwner, orderNumber: string): Promise<CustomerOrderDetail | null>;
}

export interface SessionTokens {
  issue(userId: number): string;
}

export interface Secrets {
  randomHex(bytes: number): string;
  sha256(text: string): string;
}

export interface Clock {
  now(): Date;
}

export interface AccountsConfig {
  emailFrom: string;
  storePublicUrl: string;
}
