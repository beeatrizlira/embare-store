/**
 * Serviço Melhor Envio
 *
 * Centraliza toda comunicação com a API do Melhor Envio.
 * O token NUNCA deve ser exposto fora deste arquivo.
 */

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export interface ShippingProduct {
  id: number;
  width: number;  // cm
  height: number; // cm
  length: number; // cm
  weight: number; // kg
  quantity: number;
  insurance_value?: number; // valor declarado para seguro
}

export interface ShippingOption {
  id: number;
  name: string;
  carrier: string;
  price: number;   // BRL
  deadline: number; // dias úteis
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

// ---------------------------------------------------------------------------
// Cache simples com TTL de 10 minutos
// ---------------------------------------------------------------------------

interface CacheEntry {
  data: ShippingOption[];
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 10 * 60 * 1000;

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
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

// ---------------------------------------------------------------------------
// Helper de fetch
// ---------------------------------------------------------------------------

function getBaseUrl(): string {
  const sandbox = process.env.MELHOR_ENVIO_SANDBOX !== 'false';
  return sandbox
    ? 'https://sandbox.melhorenvio.com.br'
    : 'https://melhorenvio.com.br';
}

async function melhorEnvioFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = process.env.MELHOR_ENVIO_TOKEN;
  if (!token) {
    throw new Error('MELHOR_ENVIO_TOKEN não configurado.');
  }

  const url = `${getBaseUrl()}${path}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'Embare Store (contato@embare.com.br)',
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    let detail = '';
    try {
      const body = await response.json();
      detail = body?.message ?? JSON.stringify(body);
    } catch {
      detail = await response.text();
    }
    throw new Error(
      `Melhor Envio [${response.status}] ${path}: ${detail}`,
    );
  }

  return response.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// 1. calculateShipping
// ---------------------------------------------------------------------------

/**
 * Calcula opções de frete para um conjunto de produtos.
 *
 * @param toZipcode  CEP de destino (só dígitos)
 * @param products   Lista de produtos com dimensões e quantidade
 * @returns          Opções de frete sem erros, ordenadas por preço
 */
export async function calculateShipping(params: {
  toZipcode: string;
  products: ShippingProduct[];
}): Promise<ShippingOption[]> {
  const { toZipcode, products } = params;

  // Chave de cache: destino + produtos ordenados por id para ser determinística
  const sortedProducts = [...products].sort((a, b) => a.id - b.id);
  const cacheKey = `${toZipcode}:${JSON.stringify(sortedProducts)}`;

  const cached = getCached(cacheKey);
  if (cached) return cached;

  const fromZipcode = process.env.MELHOR_ENVIO_FROM_ZIPCODE;
  if (!fromZipcode) {
    throw new Error('MELHOR_ENVIO_FROM_ZIPCODE não configurado.');
  }

  const body = {
    from: { postal_code: fromZipcode },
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
  };

  type MeCalcItem = {
    id: number;
    name: string;
    company: { name: string };
    price: string;
    delivery_time: number;
    error?: string;
  };

  const results = await melhorEnvioFetch<MeCalcItem[]>(
    '/api/v2/me/shipment/calculate',
    { method: 'POST', body: JSON.stringify(body) },
  );

  // Filtra serviços com erro (transportadora indisponível, CEP não atendido etc.)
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

// ---------------------------------------------------------------------------
// 2. addToCart
// ---------------------------------------------------------------------------

/**
 * Insere o pedido no carrinho do Melhor Envio.
 * Deve ser chamado após pagamento confirmado.
 *
 * @returns ID do pedido criado no Melhor Envio (melhor_envio_cart_id)
 */
export async function addToCart(params: {
  orderId: string | number;
  serviceId: number;
  toAddress: RecipientAddress;
  products: ShippingProduct[];
}): Promise<string> {
  const { orderId, serviceId, toAddress, products } = params;

  const fromName = process.env.MELHOR_ENVIO_FROM_NAME;
  const fromDocument = process.env.MELHOR_ENVIO_FROM_DOCUMENT;
  const fromEmail = process.env.MELHOR_ENVIO_FROM_EMAIL;
  const fromPhone = process.env.MELHOR_ENVIO_FROM_PHONE;
  const fromZipcode = process.env.MELHOR_ENVIO_FROM_ZIPCODE;

  if (!fromName || !fromDocument || !fromEmail || !fromPhone || !fromZipcode) {
    throw new Error(
      'Variáveis MELHOR_ENVIO_FROM_* não configuradas completamente.',
    );
  }

  const body = {
    service: serviceId,
    agency: null,
    from: {
      name: fromName,
      document: fromDocument,
      email: fromEmail,
      phone: fromPhone,
      postal_code: fromZipcode,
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
      name: `Produto #${p.id}`,
      quantity: p.quantity,
      unitary_value: p.insurance_value ?? 0,
    })),
    volumes: products.map((p) => ({
      height: p.height,
      width: p.width,
      length: p.length,
      weight: p.weight,
    })),
    tag: String(orderId),
    options: {
      insurance_value: products.reduce(
        (sum, p) => sum + (p.insurance_value ?? 0) * p.quantity,
        0,
      ),
      receipt: false,
      own_hand: false,
      collect: false,
    },
  };

  type MeCartResponse = { id: string };

  const result = await melhorEnvioFetch<MeCartResponse>(
    '/api/v2/me/cart',
    { method: 'POST', body: JSON.stringify(body) },
  );

  return result.id;
}

// ---------------------------------------------------------------------------
// 3. generateLabel
// ---------------------------------------------------------------------------

/**
 * Gera a etiqueta de envio para um pedido já inserido no carrinho.
 *
 * @param cartId  ID retornado por addToCart
 * @returns       URL da etiqueta PDF
 */
export async function generateLabel(cartId: string): Promise<string> {
  type MeGenerateResponse = { [cartId: string]: { link: string } };

  const result = await melhorEnvioFetch<MeGenerateResponse>(
    '/api/v2/me/shipment/generate',
    {
      method: 'POST',
      body: JSON.stringify({ orders: [cartId] }),
    },
  );

  const labelData = result[cartId];
  if (!labelData?.link) {
    throw new Error(
      `Melhor Envio não retornou link de etiqueta para o pedido ${cartId}.`,
    );
  }

  return labelData.link;
}

// ---------------------------------------------------------------------------
// 4. getTracking
// ---------------------------------------------------------------------------

/**
 * Consulta o rastreamento de um pedido.
 *
 * @param trackingCode  Código de rastreamento (ex: AA123456789BR)
 */
export async function getTracking(trackingCode: string): Promise<unknown> {
  return melhorEnvioFetch(
    `/api/v2/me/shipment/tracking?orders[]=${encodeURIComponent(trackingCode)}`,
  );
}
