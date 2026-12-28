import type { OrderEmailData } from '../../domain/order-email';
import { EmailSendError, type EmailMessage, type EmailSender, type Logger, type OrderEmailSource } from '../ports';

export class FakeOrderEmailSource implements OrderEmailSource {
  constructor(private readonly orders: OrderEmailData[] = []) {}

  async find(orderId: number): Promise<OrderEmailData | null> {
    return this.orders.find((order) => order.id === orderId) ?? null;
  }
}

export class FakeEmailSender implements EmailSender {
  sent: EmailMessage[] = [];
  attempts: string[] = [];
  private readonly failures = new Map<string, number | null>();

  failFor(to: string, httpStatus: number | null): void {
    this.failures.set(to, httpStatus);
  }

  async send(message: EmailMessage): Promise<void> {
    this.attempts.push(message.to);
    if (this.failures.has(message.to)) throw new EmailSendError(this.failures.get(message.to) ?? null);
    this.sent.push(message);
  }
}

export class FakeLogger implements Logger {
  infos: string[] = [];
  warnings: string[] = [];
  errors: string[] = [];

  info(message: string): void {
    this.infos.push(message);
  }

  warn(message: string): void {
    this.warnings.push(message);
  }

  error(message: string, error?: unknown): void {
    this.errors.push(error === undefined ? message : `${message} ${String(error)}`);
  }

  allText(): string {
    return [...this.infos, ...this.warnings, ...this.errors].join('\n');
  }
}
