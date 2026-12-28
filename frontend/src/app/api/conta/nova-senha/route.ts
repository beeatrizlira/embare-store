import { forwardToStrapi } from '../forward';

export async function POST(request: Request) {
  return forwardToStrapi(request, { path: '/conta/nova-senha', fields: ['code', 'password', 'passwordConfirmation'] });
}
