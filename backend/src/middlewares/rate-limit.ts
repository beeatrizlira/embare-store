import type { Core } from '@strapi/strapi';

type RateLimitConfig = {
  max?: number;
  windowMs?: number;
  scope?: string;
};

type Bucket = {
  count: number;
  resetAt: number;
};

const MAX_TRACKED_KEYS = 10_000;
const buckets = new Map<string, Bucket>();

function removeExpired(now: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export default (config: RateLimitConfig, _context: { strapi: Core.Strapi }) => {
  const max = config?.max ?? 30;
  const windowMs = config?.windowMs ?? 60_000;

  return async (ctx: any, next: () => Promise<unknown>) => {
    const now = Date.now();
    const key = `${config?.scope ?? `${ctx.method}:${ctx.path}`}:${ctx.request.ip}`;
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      if (buckets.size >= MAX_TRACKED_KEYS) removeExpired(now);
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (bucket.count >= max) {
      ctx.set('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      ctx.status = 429;
      ctx.body = {
        data: null,
        error: {
          status: 429,
          name: 'TooManyRequestsError',
          message: 'Muitas tentativas. Aguarde um instante e tente novamente.',
        },
      };
      return;
    }

    bucket.count += 1;
    return next();
  };
};
