import { NextRequest, NextResponse } from 'next/server';
import type { cookies } from 'next/headers';

type CookieStore = Awaited<ReturnType<typeof cookies>>;

export function createCookieJar(cookieHeader?: string) {
  const request = new NextRequest('http://loja.test', {
    headers: cookieHeader ? { cookie: cookieHeader } : {},
  });
  const response = new NextResponse();

  const store = {
    get: (name: string) => request.cookies.get(name),
    has: (name: string) => request.cookies.has(name),
    getAll: () => request.cookies.getAll(),
    set: (...args: Parameters<CookieStore['set']>) => {
      response.cookies.set(...args);
      return store;
    },
    delete: (...args: Parameters<CookieStore['delete']>) => {
      response.cookies.delete(...args);
      return store;
    },
  };

  return {
    store: store as unknown as CookieStore,
    setCookieHeader: () => response.headers.get('set-cookie'),
  };
}
