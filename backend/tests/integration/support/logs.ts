import { inspect } from 'node:util';
import { vi, type MockInstance } from 'vitest';
import type { Core } from '@strapi/strapi';
import { RECIPIENT } from './fixtures';

const LOG_LEVELS = ['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly'] as const;
const CONSOLE_LEVELS = ['error', 'warn', 'info', 'log', 'debug'] as const;

export const PERSONAL_DATA = [
  RECIPIENT.name,
  RECIPIENT.cpf,
  RECIPIENT.phone,
  RECIPIENT.email,
  RECIPIENT.street,
  RECIPIENT.zipcode,
  'Apto 45',
];

export interface CapturedLogs {
  lines(level: (typeof LOG_LEVELS)[number]): string[];
  allText(): string;
  restore(): void;
}

const serialize = (arg: unknown) => (typeof arg === 'string' ? arg : inspect(arg, { depth: 10, breakLength: Infinity }));

export function captureLogs(app: Core.Strapi): CapturedLogs {
  const log = app.log as unknown as Record<string, unknown>;
  const strapiSpies = new Map<string, MockInstance>();
  for (const level of LOG_LEVELS) {
    if (typeof log[level] === 'function') strapiSpies.set(level, vi.spyOn(log as any, level));
  }
  const consoleSpies = CONSOLE_LEVELS.map((level) => vi.spyOn(console, level));
  const every = () => [...strapiSpies.values(), ...consoleSpies];

  return {
    lines: (level) => (strapiSpies.get(level)?.mock.calls ?? []).map((call) => String(call[0])),
    allText: () =>
      every()
        .flatMap((spy) => spy.mock.calls)
        .map((call) => call.map(serialize).join(' '))
        .join('\n'),
    restore: () => every().forEach((spy) => spy.mockRestore()),
  };
}

export function expectNoPersonalData(text: string) {
  for (const personal of PERSONAL_DATA) {
    if (text.includes(personal)) throw new Error(`log contém dado pessoal da cliente: ${JSON.stringify(personal)}`);
  }
}
