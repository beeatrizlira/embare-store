import type { Core } from '@strapi/strapi';
import { readEmailConfig } from '../../order-emails/infrastructure/container';
import { ResendEmailSender } from '../../order-emails/infrastructure/resend/resend-email-sender';
import { ChangePassword } from '../application/change-password';
import { ConfirmEmail } from '../application/confirm-email';
import { DeleteAccount } from '../application/delete-account';
import { LogIn } from '../application/log-in';
import { GetProfile, UpdateProfile } from '../application/manage-profile';
import { GetMyOrder, ListMyOrders } from '../application/my-orders';
import { EmailDisabledError, type AccountsConfig, type Clock, type EmailMessage, type EmailSender } from '../application/ports';
import { RegisterAccount } from '../application/register-account';
import { RequestPasswordReset } from '../application/request-password-reset';
import { ResendConfirmation } from '../application/resend-confirmation';
import { ResetPassword } from '../application/reset-password';
import { NodeSecrets } from './node-secrets';
import { StrapiCustomerOrders } from './strapi/customer-orders';
import { StrapiCustomerProfiles } from './strapi/customer-profiles';
import { StrapiSessionTokens } from './strapi/session-tokens';
import { StrapiUserAccounts } from './strapi/user-accounts';

type Env = Record<string, string | undefined>;

const REQUIRED = ['RESEND_API_KEY', 'EMAIL_FROM'] as const;

const read = (env: Env, name: string): string => (env[name] ?? '').trim();

export function accountEmailWarnings(env: Env): string[] {
  return REQUIRED.filter((name) => !read(env, name)).map((name) => `[email] e-mails de conta desligados: falta ${name}`);
}

export class DisabledEmailSender implements EmailSender {
  async send(_message: EmailMessage): Promise<void> {
    throw new EmailDisabledError();
  }
}

export function accountEmailSender(env: Env): EmailSender {
  const settings = readEmailConfig(env);
  return settings ? new ResendEmailSender(settings.apiKey) : new DisabledEmailSender();
}

export function readAccountsConfig(env: Env): AccountsConfig {
  return { emailFrom: read(env, 'EMAIL_FROM'), storePublicUrl: read(env, 'STORE_PUBLIC_URL').replace(/\/+$/, '') };
}

const systemClock: Clock = { now: () => new Date() };

export interface AccountsModule {
  registerAccount: RegisterAccount;
  confirmEmail: ConfirmEmail;
  resendConfirmation: ResendConfirmation;
  logIn: LogIn;
  requestPasswordReset: RequestPasswordReset;
  resetPassword: ResetPassword;
  changePassword: ChangePassword;
  deleteAccount: DeleteAccount;
  getProfile: GetProfile;
  updateProfile: UpdateProfile;
  listMyOrders: ListMyOrders;
  getMyOrder: GetMyOrder;
}

export function buildAccountsModule(strapi: Core.Strapi, env: Env = process.env): AccountsModule {
  const users = new StrapiUserAccounts(strapi);
  const profiles = new StrapiCustomerProfiles(strapi);
  const orders = new StrapiCustomerOrders(strapi);
  const sessions = new StrapiSessionTokens(strapi);
  const logger = strapi.log;
  const links = { secrets: new NodeSecrets(), clock: systemClock };
  const email = () => ({ sender: accountEmailSender(env), logger, config: readAccountsConfig(env) });

  return {
    get registerAccount() {
      return new RegisterAccount({ users, profiles, ...links, ...email() });
    },
    confirmEmail: new ConfirmEmail({ users, ...links }),
    get resendConfirmation() {
      return new ResendConfirmation({ users, ...links, ...email() });
    },
    logIn: new LogIn({ users, sessions }),
    get requestPasswordReset() {
      return new RequestPasswordReset({ users, ...links, ...email() });
    },
    resetPassword: new ResetPassword({ users, ...links }),
    changePassword: new ChangePassword({ users, sessions }),
    deleteAccount: new DeleteAccount({ users, logger }),
    getProfile: new GetProfile({ profiles }),
    updateProfile: new UpdateProfile({ profiles }),
    listMyOrders: new ListMyOrders({ orders }),
    getMyOrder: new GetMyOrder({ orders }),
  };
}
