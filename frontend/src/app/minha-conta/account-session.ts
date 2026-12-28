import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { strapiServerFetch } from '@/lib/strapi-server';
import type { AccountProfile } from '@/services/account/profile';

export interface AccountSession {
  token: string;
  profile: AccountProfile;
}

function withReturnPath(target: string, path: string): string {
  return `${target}?${new URLSearchParams({ voltar: path })}`;
}

export async function requireAccount(path: string): Promise<AccountSession> {
  const token = await getSessionToken();
  if (!token) redirect(withReturnPath('/entrar', path));

  const result = await strapiServerFetch('/clientes/me', { token });
  if (result.status === 401 || result.status === 403) redirect(withReturnPath('/api/conta/sair', path));
  if (result.status < 200 || result.status >= 300) throw new Error(`perfil indisponível (${result.status})`);

  return { token, profile: (result.data as { data: AccountProfile }).data };
}
