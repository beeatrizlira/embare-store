import { NextResponse } from 'next/server';
import { getSessionToken } from '@/lib/session';
import { strapiServerFetch, type StrapiServerResult } from '@/lib/strapi-server';
import { forbiddenResponse, isSameOrigin, readAllowedFields, strapiErrorResponse, unauthorizedResponse } from '../forward';

const PROFILE_FIELDS = ['fullName', 'phone', 'cpf', 'shippingAddress'] as const;

function profileResponse(result: StrapiServerResult): NextResponse {
  if (result.status < 200 || result.status >= 300) return strapiErrorResponse(result);
  return NextResponse.json((result.data as { data: unknown }).data, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET() {
  const token = await getSessionToken();
  if (!token) return unauthorizedResponse();
  return profileResponse(await strapiServerFetch('/clientes/me', { token }));
}

export async function PUT(request: Request) {
  if (!isSameOrigin(request)) return forbiddenResponse();
  const token = await getSessionToken();
  if (!token) return unauthorizedResponse();

  const body = await readAllowedFields(request, PROFILE_FIELDS);
  return profileResponse(await strapiServerFetch('/clientes/me', { method: 'PUT', body, token }));
}
