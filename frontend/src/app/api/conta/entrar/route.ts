import { setSessionToken } from '@/lib/session';
import { forwardToStrapi } from '../forward';

export async function POST(request: Request) {
  return forwardToStrapi(request, {
    path: '/conta/entrar',
    fields: ['email', 'password'],
    onSuccess: (data) => setSessionToken((data as { jwt: string }).jwt),
  });
}
