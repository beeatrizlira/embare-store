import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cookies } from 'next/headers';
import { createCookieJar } from './testing/cookie-jar';
import { clearSession, getSessionToken, setSessionToken } from './session';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));

function useJar(cookieHeader?: string) {
  const jar = createCookieJar(cookieHeader);
  vi.mocked(cookies).mockResolvedValue(jar.store);
  return jar;
}

beforeEach(() => {
  vi.mocked(cookies).mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('session', () => {
  it('grava o token no cookie embare_sessao httpOnly, sameSite lax, path / e 30 dias', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const jar = useJar();

    await setSessionToken('jwt-123');

    const header = jar.setCookieHeader() ?? '';
    expect(header).toContain('embare_sessao=jwt-123');
    expect(header).toContain('Path=/');
    expect(header).toContain('Max-Age=2592000');
    expect(header).toContain('HttpOnly');
    expect(header.toLowerCase()).toContain('samesite=lax');
    expect(header).not.toContain('Secure');
  });

  it('marca o cookie como Secure só em produção', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const jar = useJar();

    await setSessionToken('jwt-123');

    expect(jar.setCookieHeader()).toContain('Secure');
  });

  it('lê o token do cookie da sessão', async () => {
    useJar('embare_sessao=jwt-abc; outro=1');

    await expect(getSessionToken()).resolves.toBe('jwt-abc');
  });

  it('devolve null sem o cookie da sessão', async () => {
    useJar('outro=1');

    await expect(getSessionToken()).resolves.toBeNull();
  });

  it('apaga o cookie da sessão no caminho /', async () => {
    const jar = useJar('embare_sessao=jwt-abc');

    await clearSession();

    const header = jar.setCookieHeader() ?? '';
    expect(header).toContain('embare_sessao=;');
    expect(header).toContain('Path=/');
    expect(header).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  });
});
