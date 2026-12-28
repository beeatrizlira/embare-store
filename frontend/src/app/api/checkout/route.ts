import { NextResponse } from 'next/server';
import { getSessionToken } from '@/lib/session';
import { strapiServerFetch } from '@/lib/strapi-server';
import { forbiddenResponse, isSameOrigin } from '../conta/forward';

interface RecipientAddress {
  zipcode: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  name: string;
  cpf: string;
  phone: string;
}

async function saveProfile(token: string, recipient: RecipientAddress | undefined) {
  if (!recipient) return;

  const result = await strapiServerFetch('/clientes/me', {
    method: 'PUT',
    token,
    body: {
      fullName: recipient.name,
      phone: recipient.phone,
      cpf: recipient.cpf,
      shippingAddress: {
        zipcode: recipient.zipcode,
        street: recipient.street,
        number: recipient.number,
        complement: recipient.complement ?? '',
        neighborhood: recipient.neighborhood,
        city: recipient.city,
        state: recipient.state,
      },
    },
  });
  if (result.status < 200 || result.status >= 300) {
    console.error(`[checkout] falha ao salvar o perfil da conta (${result.status})`);
  }
}

function clientIpOf(request: Request): string | null {
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbiddenResponse();

  const body = ((await request.json().catch(() => null)) ?? {}) as { recipient_address?: RecipientAddress };
  const token = await getSessionToken();
  const result = await strapiServerFetch('/checkout/session', {
    method: 'POST',
    body,
    token,
    clientIp: clientIpOf(request),
  });
  if (result.error === 'unavailable') return NextResponse.json({ error: 'unavailable' }, { status: 503 });

  if (token && result.status >= 200 && result.status < 300) await saveProfile(token, body.recipient_address);
  return NextResponse.json(result.data, { status: result.status });
}
