const STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';

export interface AboutPageContent {
  title: string;
  subtitle: string;
  content: string;
  coverImageUrl: string;
  coverImageAlt: string;
}

interface AboutPagePayload {
  data?: {
    title?: string;
    subtitle?: string;
    content?: string;
    coverImageUrl?: string;
    coverImageAlt?: string;
  };
}

function normalizeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

export async function getAboutPageContent(): Promise<AboutPageContent> {
  const fallback: AboutPageContent = {
    title: 'Sobre nos',
    subtitle: 'Conheca nossa historia e o que inspira cada colecao.',
    content: '',
    coverImageUrl: '',
    coverImageAlt: '',
  };

  const response = await fetch(`${STRAPI_URL}/api/about-page/public`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
    next: { revalidate: 60 },
  });

  if (!response.ok) {
    throw new Error('Nao foi possivel carregar a pagina Sobre nos.');
  }

  const payload = (await response.json()) as AboutPagePayload;
  const source = payload.data;
  if (!source || typeof source !== 'object') {
    return fallback;
  }

  return {
    title: normalizeText(source.title) || fallback.title,
    subtitle: normalizeText(source.subtitle) || fallback.subtitle,
    content: normalizeText(source.content),
    coverImageUrl: normalizeText(source.coverImageUrl),
    coverImageAlt: normalizeText(source.coverImageAlt),
  };
}
