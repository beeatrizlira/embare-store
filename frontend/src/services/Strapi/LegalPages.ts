const STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';

export interface LegalPageContent {
  title: string;
  subtitle: string;
  content: string;
}

interface LegalPagePayload {
  data?: {
    title?: string;
    subtitle?: string;
    content?: string;
  };
}

function normalizeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

async function fetchLegalPage(
  endpoint: string,
  fallback: LegalPageContent,
): Promise<LegalPageContent> {
  const response = await fetch(`${STRAPI_URL}${endpoint}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
    next: { revalidate: 60 },
  });

  if (!response.ok) {
    throw new Error('Nao foi possivel carregar a pagina legal.');
  }

  const payload = (await response.json()) as LegalPagePayload;
  const source = payload.data;
  if (!source || typeof source !== 'object') {
    return fallback;
  }

  return {
    title: normalizeText(source.title) || fallback.title,
    subtitle: normalizeText(source.subtitle) || fallback.subtitle,
    content: normalizeText(source.content),
  };
}

export async function getPrivacyPageContent(): Promise<LegalPageContent> {
  const fallback: LegalPageContent = {
    title: 'Politica de Privacidade',
    subtitle:
      'Saiba como coletamos, usamos e protegemos os seus dados pessoais.',
    content: '',
  };

  return fetchLegalPage('/api/privacy-page/public', fallback);
}

export async function getTermsPageContent(): Promise<LegalPageContent> {
  const fallback: LegalPageContent = {
    title: 'Termos e Condicoes',
    subtitle: 'Regras para uso do site e realizacao de compras.',
    content: '',
  };

  return fetchLegalPage('/api/terms-page/public', fallback);
}
