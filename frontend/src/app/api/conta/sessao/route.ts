import { NextResponse } from 'next/server';
import { getSessionToken } from '@/lib/session';

export async function GET() {
  const token = await getSessionToken();
  return NextResponse.json({ logado: Boolean(token) }, { headers: { 'Cache-Control': 'no-store' } });
}
