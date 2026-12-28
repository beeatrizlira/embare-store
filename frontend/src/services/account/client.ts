export interface AccountResponse {
  ok: boolean;
  error?: string;
  fields?: Record<string, string>;
}

export async function postAccount(route: string, body: Record<string, string>): Promise<AccountResponse> {
  try {
    const response = await fetch(`/api/conta/${route}`, {
      method: 'POST',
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
