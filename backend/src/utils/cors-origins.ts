const DEV_ORIGINS = ['http://localhost:3000'];

export function corsOrigins(env: Record<string, string | undefined>): string[] {
  const origins = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins.length > 0 ? origins : DEV_ORIGINS;
}
