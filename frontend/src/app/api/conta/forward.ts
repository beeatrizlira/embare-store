import { NextResponse } from 'next/server';
import { strapiServerFetch, type StrapiServerResult } from '@/lib/strapi-server';

interface ForwardOptions {
  path: string;
  fields: readonly string[];
  method?: 'POST' | 'PUT';
  token?: string | null;
  onSuccess?: (data: unknown) => void | Promise<void>;
}

interface StrapiErrorBody {
  error?: { code?: unknown; fields?: Record<string, string> };
}

export function isSameOrigin(request: Request): boolean {
  return request.headers.get('origin') === new URL(request.url).origin;
}

export function forbiddenResponse(): NextResponse {
  return NextResponse.json({ error: 'forbidden' }, { status: 403 });
}

export function unauthorizedResponse(): NextResponse {
  return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
}

export function strapiErrorResponse(result: StrapiServerResult): NextResponse {
  if (result.error === 'unavailable') return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  if (result.status === 429) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

  const error = (result.data as StrapiErrorBody | null)?.error;
  if (typeof error?.code === 'string') {
    const body = error.fields ? { error: error.code, fields: error.fields } : { error: error.code };
    return NextResponse.json(body, { status: result.status });
  }

  if (result.status === 401 || result.status === 403) return unauthorizedResponse();
  return NextResponse.json({ error: 'unexpected' }, { status: 502 });
}

export async function readAllowedFields(request: Request, fields: readonly string[]): Promise<Record<string, unknown>> {
  const raw: unknown = await request.json().catch(() => null);
  if (!raw || typeof raw !== 'object') return {};

  const source = raw as Record<string, unknown>;
  return Object.fromEntries(fields.filter((field) => field in source).map((field) => [field, source[field]]));
}

export async function forwardToStrapi(request: Request, options: ForwardOptions): Promise<NextResponse> {
  if (!isSameOrigin(request)) return forbiddenResponse();

  const body = await readAllowedFields(request, options.fields);
  const result = await strapiServerFetch(options.path, {
    method: options.method ?? 'POST',
    body,
    token: options.token,
  });

  if (result.status < 200 || result.status >= 300) return strapiErrorResponse(result);

  await options.onSuccess?.(result.data);
  return NextResponse.json({ ok: true });
}
