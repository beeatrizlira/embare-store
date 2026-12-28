const TOKEN_FORMAT = /^(\d+)\.([0-9a-f]+)$/;

export type LinkTokenCheck = { ok: true } | { ok: false };

export function createLinkToken(randomHex: string, issuedAt: Date): string {
  return `${Math.floor(issuedAt.getTime() / 1000)}.${randomHex}`;
}

export function parseLinkToken(token: string, now: Date, maxAgeSeconds: number): LinkTokenCheck {
  const match = TOKEN_FORMAT.exec(token);
  if (!match) return { ok: false };
  const ageSeconds = now.getTime() / 1000 - Number(match[1]);
  if (ageSeconds < 0 || ageSeconds > maxAgeSeconds) return { ok: false };
  return { ok: true };
}

export function hashLinkToken(token: string, sha256: (text: string) => string): string {
  return sha256(token);
}
