// Tipo padrão do Next.js para searchParams em Server Components
export type SearchParams = { [key: string]: string | string[] | undefined };

/**
 * Tenta extrair uma string limpa de um parâmetro.
 * Se vier um array (ex: ?busca=a&busca=b), pega o primeiro.
 */
export function getStringParam(
  params: SearchParams,
  key: string,
): string | undefined {
  const value = params[key];
  if (!value) return undefined;

  // Se for array, pega o primeiro item. Se for string, usa ela mesma.
  const cleanValue = Array.isArray(value) ? value[0] : value;

  return cleanValue.trim() === '' ? undefined : cleanValue;
}

/**
 * Tenta converter um parâmetro para Number.
 * Retorna undefined se for inválido ou vazio.
 */
export function getNumberParam(
  params: SearchParams,
  key: string,
): number | undefined {
  const value = getStringParam(params, key);

  if (!value) return undefined;

  const number = Number(value);

  // Evita retornar NaN se o usuário digitar algo errado na URL
  return isNaN(number) ? undefined : number;
}
