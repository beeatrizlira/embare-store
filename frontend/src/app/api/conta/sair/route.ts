import { NextResponse } from 'next/server';
import { clearSession } from '@/lib/session';
import { safeReturnPath } from '@/services/account/return-path';
import { forbiddenResponse, isSameOrigin } from '../forward';

export async function GET(request: Request) {
  await clearSession();
  const target = new URL('/entrar', request.url);
  target.searchParams.set('voltar', safeReturnPath(new URL(request.url).searchParams.get('voltar')));
  return NextResponse.redirect(target);
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbiddenResponse();
  await clearSession();
  return NextResponse.redirect(new URL('/', request.url), 303);
}
