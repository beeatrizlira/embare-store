import type { OrderEmailData } from '../domain/order-email';

export interface EmailMessage {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

export interface OrderEmailSource {
  find(orderId: number): Promise<OrderEmailData | null>;
}

export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string, error?: unknown): void;
}

export interface OrderEmailsConfig {
  from: string;
  storeEmail: string | null;
  storePublicUrl: string;
  strapiPublicUrl: string | null;
}

export class EmailSendError extends Error {
  constructor(readonly httpStatus: number | null) {
    super(`Resend ${httpStatus === null ? 'sem resposta' : `HTTP ${httpStatus}`}`);
    this.name = 'EmailSendError';
  }
}
