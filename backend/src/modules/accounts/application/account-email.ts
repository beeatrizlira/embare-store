import type { EmailContent } from '../../order-emails/domain/order-email';
import { createLinkToken, hashLinkToken, parseLinkToken } from '../domain/link-token';
import { EmailDisabledError, EmailSendError, type AccountsConfig, type Clock, type EmailSender, type Logger, type Secrets } from './ports';

const TOKEN_BYTES = 32;

export type AccountEmailKind = 'confirmação' | 'nova senha';

export interface LinkTokenDeps {
  secrets: Secrets;
  clock: Clock;
}

export interface AccountEmailDeps {
  sender: EmailSender;
  logger: Logger;
  config: AccountsConfig;
}

export function issueLinkToken({ secrets, clock }: LinkTokenDeps): { token: string; hash: string } {
  const token = createLinkToken(secrets.randomHex(TOKEN_BYTES), clock.now());
  return { token, hash: hashLinkToken(token, (text) => secrets.sha256(text)) };
}

export function validLinkHash({ secrets, clock }: LinkTokenDeps, token: unknown, maxAgeSeconds: number): string | null {
  if (typeof token !== 'string' || !parseLinkToken(token, clock.now(), maxAgeSeconds).ok) return null;
  return hashLinkToken(token, (text) => secrets.sha256(text));
}

export async function sendAccountEmail(
  { sender, logger, config }: AccountEmailDeps,
  userId: number,
  kind: AccountEmailKind,
  to: string,
  content: EmailContent,
): Promise<void> {
  try {
    await sender.send({ from: config.emailFrom, to, ...content });
    logger.info(`[email] conta ${userId}: ${kind} enviada`);
  } catch (error) {
    if (error instanceof EmailDisabledError) {
      logger.warn(`[email] conta ${userId}: ${kind} não enviada (envio desligado)`);
      return;
    }
    const reason = error instanceof EmailSendError ? error.message : 'erro inesperado';
    logger.error(`[email] conta ${userId}: falha ao enviar ${kind} (${reason})`);
  }
}
