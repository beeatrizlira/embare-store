export interface ShippingProduct {
  id: number;
  name?: string;
  width: number; // cm
  height: number; // cm
  length: number; // cm
  weight: number; // kg
  quantity: number;
  insurance_value?: number; // BRL por unidade
}

export interface ShippingOption {
  id: number;
  name: string;
  carrier: string;
  price: number; // BRL
  deadline: number; // dias uteis
}

export interface RecipientAddress {
  name: string;
  cpf: string;
  email: string;
  phone: string;
  zipcode: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
}

const REQUEST_TIMEOUT_MS = 15_000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;

const cache = new Map<string, { data: ShippingOption[]; expiresAt: number }>();

function getCached(key: string): ShippingOption[] | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key: string, data: ShippingOption[]): void {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

function getBaseUrl(): string {
  return process.env.MELHOR_ENVIO_SANDBOX === 'false'
    ? 'https://melhorenvio.com.br'
    : 'https://sandbox.melhorenvio.com.br';
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} não configurado.`);
  return value;
}

function requestHeaders(): Record<string, string> {
  return {
    Accept: 'application/json',
    Authorization: `Bearer ${requireEnv('MELHOR_ENVIO_TOKEN')}`,
    'User-Agent': `Embare Store (${requireEnv('MELHOR_ENVIO_FROM_EMAIL')})`,
  };
}

async function failure(response: Response, path: string): Promise<Error> {
  const detail = await response.text().catch(() => '');
  return new Error(`Melhor Envio [${response.status}] ${path}: ${detail.slice(0, 500)}`);
}

async function melhorEnvioFetch<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${getBaseUrl()}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { ...requestHeaders(), 'Content-Type': 'application/json' },
  });

  if (!response.ok) throw await failure(response, path);

  return response.json() as Promise<T>;
}

export interface ShipmentOrderState {
  status: string | null;
  paid_at: string | null;
  generated_at: string | null;
  canceled_at: string | null;
  expired_at: string | null;
}

export async function findShipmentOrder(orderId: string): Promise<ShipmentOrderState | null> {
  const path = `/api/v2/me/orders/${encodeURIComponent(orderId)}`;
  const response = await fetch(`${getBaseUrl()}${path}`, {
    method: 'GET',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: requestHeaders(),
  });

  if (response.status === 404) return null;
  if (!response.ok) throw await failure(response, path);

  const data = (await response.json()) as Record<string, unknown>;
  const field = (key: string) => (typeof data[key] === 'string' && data[key] ? (data[key] as string) : null);
  return {
    status: field('status'),
    paid_at: field('paid_at'),
    generated_at: field('generated_at'),
    canceled_at: field('canceled_at'),
    expired_at: field('expired_at'),
  };
}

export async function calculateShipping(params: {
  toZipcode: string;
  products: ShippingProduct[];
}): Promise<ShippingOption[]> {
  const { toZipcode, products } = params;

  const sortedProducts = [...products].sort((a, b) => a.id - b.id);
  const cacheKey = `${toZipcode}:${JSON.stringify(sortedProducts)}`;

  const cached = getCached(cacheKey);
  if (cached) return cached;

  type MeCalcItem = {
    id: number;
    name: string;
    company: { name: string };
    price: string;
    delivery_time: number;
    error?: string;
  };

  const results = await melhorEnvioFetch<MeCalcItem[]>('/api/v2/me/shipment/calculate', {
    from: { postal_code: requireEnv('MELHOR_ENVIO_FROM_ZIPCODE') },
    to: { postal_code: toZipcode },
    products: products.map((p) => ({
      id: String(p.id),
      width: p.width,
      height: p.height,
      length: p.length,
      weight: p.weight,
      insurance_value: p.insurance_value ?? 0,
      quantity: p.quantity,
    })),
  });

  const options: ShippingOption[] = results
    .filter((item) => !item.error && item.price)
    .map((item) => ({
      id: item.id,
      name: item.name,
      carrier: item.company.name,
      price: parseFloat(item.price),
      deadline: item.delivery_time,
    }))
    .sort((a, b) => a.price - b.price);

  setCached(cacheKey, options);
  return options;
}

function buildSingleVolume(products: ShippingProduct[]) {
  return products.reduce(
    (volume, p) => ({
      width: Math.max(volume.width, p.width),
      length: Math.max(volume.length, p.length),
      height: volume.height + p.height * p.quantity,
      weight: volume.weight + p.weight * p.quantity,
    }),
    { width: 0, length: 0, height: 0, weight: 0 },
  );
}

function senderDocument(): { document: string } | { company_document: string } {
  const digits = requireEnv('MELHOR_ENVIO_FROM_DOCUMENT').replace(/\D/g, '');
  if (digits.length === 14) return { company_document: digits };
  if (digits.length === 11) return { document: digits };
  throw new Error('MELHOR_ENVIO_FROM_DOCUMENT deve ser um CPF ou CNPJ.');
}

export async function addToCart(params: {
  orderId: string | number;
  serviceId: number;
  toAddress: RecipientAddress;
  products: ShippingProduct[];
}): Promise<string> {
  const { orderId, serviceId, toAddress, products } = params;

  const result = await melhorEnvioFetch<{ id: string }>('/api/v2/me/cart', {
    service: serviceId,
    from: {
      name: requireEnv('MELHOR_ENVIO_FROM_NAME'),
      ...senderDocument(),
      email: requireEnv('MELHOR_ENVIO_FROM_EMAIL'),
      phone: requireEnv('MELHOR_ENVIO_FROM_PHONE'),
      postal_code: requireEnv('MELHOR_ENVIO_FROM_ZIPCODE'),
      address: requireEnv('MELHOR_ENVIO_FROM_ADDRESS'),
      number: requireEnv('MELHOR_ENVIO_FROM_NUMBER'),
      district: requireEnv('MELHOR_ENVIO_FROM_DISTRICT'),
      city: requireEnv('MELHOR_ENVIO_FROM_CITY'),
      state_abbr: requireEnv('MELHOR_ENVIO_FROM_STATE'),
      country_id: 'BR',
    },
    to: {
      name: toAddress.name,
      document: toAddress.cpf,
      email: toAddress.email,
      phone: toAddress.phone,
      postal_code: toAddress.zipcode,
      address: toAddress.street,
      number: toAddress.number,
      complement: toAddress.complement ?? '',
      district: toAddress.neighborhood,
      city: toAddress.city,
      state_abbr: toAddress.state,
      country_id: 'BR',
    },
    products: products.map((p) => ({
      name: p.name ?? `Produto #${p.id}`,
      quantity: p.quantity,
      unitary_value: p.insurance_value ?? 0,
    })),
    // Correios, J&T e Loggi aceitam um unico volume por envio.
    volumes: [buildSingleVolume(products)],
    tag: String(orderId),
    options: {
      insurance_value: products.reduce(
        (sum, p) => sum + (p.insurance_value ?? 0) * p.quantity,
        0,
      ),
      receipt: false,
      own_hand: false,
      non_commercial: true,
    },
  });

  return result.id;
}

export async function purchaseLabel(cartId: string): Promise<void> {
  await melhorEnvioFetch('/api/v2/me/shipment/checkout', { orders: [cartId] });
}

export async function generateLabel(cartId: string): Promise<void> {
  const result = await melhorEnvioFetch<Record<string, { status?: boolean; message?: string }>>(
    '/api/v2/me/shipment/generate',
    { orders: [cartId] },
  );

  if (!result[cartId]?.status) {
    throw new Error(
      `Melhor Envio não gerou a etiqueta ${cartId}: ${result[cartId]?.message ?? 'sem detalhes'}.`,
    );
  }
}

export async function printLabel(cartId: string): Promise<string> {
  const result = await melhorEnvioFetch<{ url?: string }>('/api/v2/me/shipment/print', {
    mode: 'private',
    orders: [cartId],
  });

  if (!result.url) {
    throw new Error(`Melhor Envio não retornou o link de impressão da etiqueta ${cartId}.`);
  }

  return result.url;
}
