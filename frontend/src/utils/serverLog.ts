export function logStrapiFailure(context: string, error: unknown) {
  const detail =
    error instanceof Error ? `${error.name}: ${error.message}` : 'erro desconhecido';
  console.error(`[${context}] Falha ao consultar o Strapi. ${detail}`);
}
