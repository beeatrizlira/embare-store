const STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';

export interface ShippingOption {
  id: number;
  name: string;
  carrier: string;
  price: number;
  deadline: number;
}

interface CalculateShippingParams {
  zipcode: string;
  orderItems: { productId: number; quantity: number }[];
}

interface ShippingErrorPayload {
  error?: { message?: string };
  message?: string;
}

function parseShippingError(payload: unknown): string {
  const source = payload as ShippingErrorPayload | null;
  const message = source?.error?.message ?? source?.message;

  if (typeof message === 'string' && message.trim()) {
    return message.trim();
  }

  return 'Não foi possível calcular o frete. Tente novamente.';
}

export async function calculateShipping(
  params: CalculateShippingParams,
): Promise<ShippingOption[]> {
  const cleanZip = params.zipcode.replace(/\D/g, '');
  if (cleanZip.length !== 8) {
    throw new Error('CEP inválido. Informe 8 dígitos numéricos.');
  }

  if (!params.orderItems.length) {
    throw new Error('Nenhum item informado para calcular o frete.');
  }

  const response = await fetch(`${STRAPI_URL}/api/shipping/calculate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      zipcode: cleanZip,
      orderItems: params.orderItems,
    }),
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(parseShippingError(payload));
  }

  const data = payload?.data;
  if (!Array.isArray(data)) {
    throw new Error('Resposta inesperada do servidor ao calcular frete.');
  }

  return data as ShippingOption[];
}
