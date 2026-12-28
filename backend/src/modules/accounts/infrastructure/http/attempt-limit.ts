import { createHash } from 'node:crypto';

export type AttemptSubject = 'email' | 'confirmation' | 'code' | 'user';

export interface AttemptRequest {
  body: unknown;
  userId?: unknown;
}

export interface AttemptLimiter {
  allow(key: string): boolean;
  reset(): void;
  size(): number;
}

interface LimiterOptions {
  max: number;
  windowMs: number;
  maxKeys?: number;
  now?: () => number;
}

export const ATTEMPT_LIMIT = { max: 5, windowMs: 5 * 60_000 };

const MAX_TRACKED_KEYS = 10_000;

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

function subjectValue(subject: AttemptSubject, request: AttemptRequest): string | null {
  if (subject === 'user') {
    const { userId } = request;
    return typeof userId === 'number' || (typeof userId === 'string' && userId !== '') ? String(userId) : null;
  }
  const raw = request.body && typeof request.body === 'object' ? (request.body as Record<string, unknown>)[subject] : undefined;
  if (typeof raw !== 'string') return null;
  const value = subject === 'email' ? raw.trim().toLowerCase() : raw;
  return value.trim() === '' ? null : value;
}

export function attemptKey(route: string, subject: AttemptSubject, request: AttemptRequest): string | null {
  const value = subjectValue(subject, request);
  return value === null ? null : `${route}|${subject}|${sha256(value)}`;
}

export function createAttemptLimiter({ max, windowMs, maxKeys = MAX_TRACKED_KEYS, now = Date.now }: LimiterOptions): AttemptLimiter {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  const removeExpired = (at: number) => {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= at) buckets.delete(key);
    }
  };

  const makeRoom = (at: number) => {
    if (buckets.size < maxKeys) return;
    removeExpired(at);
    for (const key of buckets.keys()) {
      if (buckets.size < maxKeys) break;
      buckets.delete(key);
    }
  };

  return {
    allow(key) {
      const at = now();
      const bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= at) {
        buckets.delete(key);
        makeRoom(at);
        buckets.set(key, { count: 1, resetAt: at + windowMs });
        return true;
      }
      if (bucket.count >= max) return false;
      bucket.count += 1;
      return true;
    },
    reset() {
      buckets.clear();
    },
    size() {
      return buckets.size;
    },
  };
}

export const accountAttempts = createAttemptLimiter(ATTEMPT_LIMIT);
