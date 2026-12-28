import { getSessionToken, setSessionToken } from '@/lib/session';
import { forbiddenResponse, forwardToStrapi, isSameOrigin, unauthorizedResponse } from '../forward';

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbiddenResponse();
  const token = await getSessionToken();
  if (!token) return unauthorizedResponse();

  return forwardToStrapi(request, {
    path: '/conta/trocar-senha',
    fields: ['currentPassword', 'password', 'passwordConfirmation'],
    token,
    onSuccess: (data) => setSessionToken((data as { jwt: string }).jwt),
  });
}
