const STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';

interface CheckoutItemInput {
  productId: number;
  productVariantId?: number | null;
  quantity: number;
}

interface ShippingInput {
  service_id: number;
  service: string;
  carrier: string;
  price: number;
  deadline: number;
}

interface AddressInput {
  zipcode: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
}

interface CustomerInput {
  name: string;
  cpf: string;
  phone: string;
  email: string;
}

interface CreateCheckoutSessionInput {
  customerEmail: string;
  items: CheckoutItemInput[];
  currency?: string;
  shipping?: ShippingInput;
  address?: AddressInput;
  customer?: CustomerInput;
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
      ...(input.shipping && {
        shipping_service_id: input.shipping.service_id,
        shipping_service: input.shipping.service,
        shipping_carrier: input.shipping.carrier,
        shipping_price: input.shipping.price,
        shipping_deadline: input.shipping.deadline,
      }),
      ...(input.address &&
        input.customer && {
          recipient_address: {
            zipcode: input.address.zipcode,
            street: input.address.street,
            number: input.address.number,
            complement: input.address.complement,
            neighborhood: input.address.neighborhood,
            city: input.address.city,
            state: input.address.state,
            name: input.customer.name,
            cpf: input.customer.cpf,
            phone: input.customer.phone,
            email: input.customer.email,
          },
        }),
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
