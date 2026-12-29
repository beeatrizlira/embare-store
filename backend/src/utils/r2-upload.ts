type Env = Record<string, string | undefined>;

const R2_VARS = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_URL'] as const;

const DEFAULT_MEDIA_SOURCES = ["'self'", 'data:', 'blob:', 'https://market-assets.strapi.io'];

const value = (env: Env, name: string) => env[name]?.trim() ?? '';

export function r2UploadConfig(env: Env) {
  const missing = R2_VARS.filter((name) => !value(env, name));
  if (missing.length === R2_VARS.length) return null;
  if (missing.length > 0) throw new Error(`Configuração do R2 incompleta: falta ${missing.join(', ')}`);

  return {
    provider: 'aws-s3',
    providerOptions: {
      baseUrl: value(env, 'R2_PUBLIC_URL').replace(/\/+$/, ''),
      rootPath: 'uploads',
      s3Options: {
        endpoint: `https://${value(env, 'R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
        region: 'auto',
        credentials: {
          accessKeyId: value(env, 'R2_ACCESS_KEY_ID'),
          secretAccessKey: value(env, 'R2_SECRET_ACCESS_KEY'),
        },
        params: { Bucket: value(env, 'R2_BUCKET') },
      },
    },
  };
}

export function mediaSources(env: Env): string[] {
  const publicUrl = value(env, 'R2_PUBLIC_URL');
  return publicUrl ? [...DEFAULT_MEDIA_SOURCES, new URL(publicUrl).origin] : DEFAULT_MEDIA_SOURCES;
}
