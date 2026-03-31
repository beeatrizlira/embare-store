const STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';

interface CheckoutItemInput {
  productId: number;
  productVariantId?: number | null;
  quantity: number;
}

interface CreateCheckoutSessionInput {
  customerEmail: string;
  items: CheckoutItemInput[];
  currency?: string;
}

interface CheckoutSessionData {
  orderId: number;
  orderNumber: string;
  checkoutUrl: string;
}

interface CheckoutErrorPayload {
  error?: { message?: string };
  message?: string;
  data?: { message?: string };
}

function parseCheckoutError(payload: unknown): string {
  const source = payload as CheckoutErrorPayload | null;
  const message =
    source?.error?.message ??
    source?.message ??
    source?.data?.message;

  if (typeof message === 'string' && message.trim()) {
    return message.trim();
  }

  return 'Nao foi possivel iniciar o pagamento.';
}

export async function createCheckoutSession(
  input: CreateCheckoutSessionInput,
): Promise<CheckoutSessionData> {
  const response = await fetch(`${STRAPI_URL}/api/checkout/session`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      customerEmail: input.customerEmail,
      items: input.items,
      currency: input.currency ?? 'BRL',
    }),
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(parseCheckoutError(payload));
  }

  const data = payload?.data;
  if (!data || typeof data.checkoutUrl !== 'string' || !data.checkoutUrl) {
    throw new Error('A URL de pagamento nao foi retornada.');
  }

  return data as CheckoutSessionData;
}
