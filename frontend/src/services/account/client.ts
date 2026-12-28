import type { AccountProfile } from './profile';

export interface AccountResponse {
  ok: boolean;
  error?: string;
  fields?: Record<string, string>;
}

async function sendAccount(method: 'POST' | 'PUT', route: string, body: unknown): Promise<AccountResponse> {
  try {
    const response = await fetch(`/api/conta/${route}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.ok) return { ok: true };

    const data = (await response.json().catch(() => ({}))) as Omit<AccountResponse, 'ok'>;
    return { ok: false, error: data.error, fields: data.fields };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

export function postAccount(route: string, body: Record<string, string>): Promise<AccountResponse> {
  return sendAccount('POST', route, body);
}

export function putAccount(route: string, body: Record<string, unknown>): Promise<AccountResponse> {
  return sendAccount('PUT', route, body);
}

export async function getAccountProfile(): Promise<AccountProfile | null> {
  try {
    const response = await fetch('/api/conta/perfil', { cache: 'no-store' });
    return response.ok ? ((await response.json()) as AccountProfile) : null;
  } catch {
    return null;
  }
}
