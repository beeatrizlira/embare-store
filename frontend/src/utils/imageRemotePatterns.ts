type Env = Record<string, string | undefined>;

interface RemotePattern {
  protocol: 'http' | 'https';
  hostname: string;
  port: string;
  pathname: string;
}

const UPLOADS_PATH = '/uploads/**';

const LOCAL_STRAPI: RemotePattern = { protocol: 'http', hostname: 'localhost', port: '1337', pathname: UPLOADS_PATH };

function uploadsPattern(url: string | undefined): RemotePattern[] {
  if (!url?.trim()) return [];
  const { protocol, hostname, port } = new URL(url);
  return [{ protocol: protocol === 'https:' ? 'https' : 'http', hostname, port, pathname: UPLOADS_PATH }];
}

export function imageRemotePatterns(env: Env): RemotePattern[] {
  return [LOCAL_STRAPI, ...uploadsPattern(env.NEXT_PUBLIC_STRAPI_URL), ...uploadsPattern(env.NEXT_PUBLIC_MEDIA_URL)];
}
