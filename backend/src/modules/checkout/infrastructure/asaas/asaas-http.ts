import { PaymentProviderRejectedError, PaymentProviderUnavailableError } from '../../application/ports';

export type AsaasEnvironment = 'sandbox' | 'production';

const BASE_URLS: Record<AsaasEnvironment, string> = {
  sandbox: 'https://api-sandbox.asaas.com/v3',
  production: 'https://api.asaas.com/v3',
};

export interface AsaasHttpConfig {
  apiKey: string;
  environment: AsaasEnvironment;
  fetch?: typeof fetch;
}

export interface AsaasRequest {
  method: 'GET' | 'POST';
  path: string;
  body?: unknown;
  timeoutMs: number;
}

function causeOf(error: unknown): string {
  if (error instanceof Error && error.name === 'TimeoutError') return 'tempo esgotado';
  const code = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
  if (typeof code === 'string') return `falha de rede ${code}`;
  return `falha de rede ${error instanceof Error ? error.name : 'desconhecida'}`;
}

async function errorCodes(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { errors?: Array<{ code?: unknown }> };
    const codes = (body.errors ?? []).map((item) => item.code).filter((code) => typeof code === 'string');
    return codes.join(', ');
  } catch {
    return '';
  }
}

export async function asaasRequest<T>(config: AsaasHttpConfig, request: AsaasRequest): Promise<T> {
  const route = `${request.method} ${request.path.split('?')[0]}`;
  const fetchImpl = config.fetch ?? fetch;

  let response: Response;
  try {
    response = await fetchImpl(`${BASE_URLS[config.environment]}${request.path}`, {
      method: request.method,
      signal: AbortSignal.timeout(request.timeoutMs),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        access_token: config.apiKey,
        'User-Agent': 'embare-store',
      },
      ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
    });
  } catch (error) {
    throw new PaymentProviderUnavailableError(`Asaas ${route}: ${causeOf(error)}.`);
  }

  if (response.status === 400) {
    throw new PaymentProviderRejectedError(`Asaas ${route} [400]: ${await errorCodes(response)}`);
  }
  if (!response.ok) {
    throw new PaymentProviderUnavailableError(`Asaas ${route} [${response.status}]: ${await errorCodes(response)}`);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new PaymentProviderUnavailableError(`Asaas ${route} [${response.status}]: resposta inválida.`);
  }
}
