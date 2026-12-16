'use client';

import { useEffect, useState } from 'react';
import {
  deriveSuccessView,
  type SuccessView,
} from '@/components/CheckoutSuccessPage/successView';
import {
  getCheckoutStatus,
  type CheckoutStatus,
  type CheckoutStatusResult,
} from '@/services/Strapi/Checkout';

const POLL_INTERVAL_MS = 3_000;

interface CheckoutStatusState {
  view: SuccessView;
  status: CheckoutStatus | null;
}

export function useCheckoutStatus(sessionId: string | null): CheckoutStatusState {
  const [state, setState] = useState<CheckoutStatusState>({
    view: sessionId ? 'confirming' : 'not_found',
    status: null,
  });

  useEffect(() => {
    if (!sessionId) return;

    const startedAt = Date.now();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let latest: CheckoutStatusResult | null = null;

    async function poll(id: string) {
      latest = await getCheckoutStatus(id).catch(() => latest);
      if (cancelled) return;

      const view = deriveSuccessView(latest, Date.now() - startedAt);
      setState({ view, status: latest?.found ? latest.status : null });
      if (view === 'confirming') timer = setTimeout(() => void poll(id), POLL_INTERVAL_MS);
    }

    void poll(sessionId);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sessionId]);

  return state;
}
