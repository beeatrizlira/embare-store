const RESEND_HOST = 'api.resend.com';

export interface ResendCall {
  authorization: string | null;
  body: { from: string; to: string[]; subject: string; html: string; text: string };
}

export function installResendStub() {
  const previousFetch = globalThis.fetch;
  const calls: ResendCall[] = [];
  let failure: number | 'network' | null = null;

  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (url.hostname !== RESEND_HOST) return previousFetch(input, init);

    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ authorization: headers.Authorization ?? null, body: JSON.parse(String(init?.body)) });
    if (failure === 'network') throw new TypeError('fetch failed');
    if (failure !== null) {
      return new Response(JSON.stringify({ message: 'erro' }), { status: failure, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ id: `email_${calls.length}` }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  return {
    calls,
    to(address: string) {
      return calls.filter((call) => call.body.to.includes(address));
    },
    fail(next: number | 'network' | null) {
      failure = next;
    },
    reset() {
      calls.length = 0;
      failure = null;
    },
    restore() {
      globalThis.fetch = previousFetch;
    },
  };
}
