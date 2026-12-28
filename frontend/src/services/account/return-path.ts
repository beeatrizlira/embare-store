const DEFAULT_RETURN_PATH = '/minha-conta';

export function safeReturnPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw[1] === '/' || /[\\\s]/.test(raw)) return DEFAULT_RETURN_PATH;
  return raw;
}
