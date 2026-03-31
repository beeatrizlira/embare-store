const STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';

export interface FaqItem {
  id: number;
  question: string;
  answer: string;
}

export interface FaqPageContent {
  title: string;
  subtitle: string;
  items: FaqItem[];
}

interface FaqResponsePayload {
  data?: {
    title?: string;
    subtitle?: string;
    items?: Array<{
      id?: number;
      question?: string;
      answer?: string;
    }>;
  };
}

function normalizeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function normalizeNumber(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.floor(parsed);
}

export async function getFaqPageContent(): Promise<FaqPageContent> {
  const fallback: FaqPageContent = {
    title: 'Perguntas frequentes',
    subtitle: 'Tire suas duvidas sobre pedidos, pagamento e entrega.',
    items: [],
  };

  const response = await fetch(`${STRAPI_URL}/api/faq-page/public`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
    next: { revalidate: 60 },
  });

  if (!response.ok) {
    throw new Error('Nao foi possivel carregar as perguntas frequentes.');
  }

  const payload = (await response.json()) as FaqResponsePayload;
  const data = payload.data;
  if (!data || typeof data !== 'object') {
    return fallback;
  }

  const items = Array.isArray(data.items)
    ? data.items
        .map((item) => ({
          id: normalizeNumber(item.id),
          question: normalizeText(item.question),
          answer: normalizeText(item.answer),
        }))
        .filter((item) => item.id > 0 && item.question && item.answer)
    : [];

  return {
    title: normalizeText(data.title) || fallback.title,
    subtitle: normalizeText(data.subtitle) || fallback.subtitle,
    items,
  };
}
