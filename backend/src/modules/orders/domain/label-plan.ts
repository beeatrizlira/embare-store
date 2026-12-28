export type LabelStep = 'createCart' | 'purchase' | 'generate' | 'print';

export interface RemoteLabelState {
  purchased: boolean;
  generated: boolean;
  canceled: boolean;
}

export type LabelPlan = { steps: LabelStep[] } | { blocked: 'canceled' };

const LEGACY_IN_PROGRESS_MARKER = 'gerando';
const LOCK_MINUTES = 5;

export function existingCartId(stored: string | null): string | null {
  const value = (stored ?? '').trim();
  if (!value || value === LEGACY_IN_PROGRESS_MARKER) return null;
  return value;
}

export function planLabel(remote: RemoteLabelState | null): LabelPlan {
  if (!remote) return { steps: ['createCart', 'purchase', 'generate', 'print'] };
  if (remote.canceled) return { blocked: 'canceled' };
  if (remote.generated) return { steps: ['print'] };
  if (remote.purchased) return { steps: ['generate', 'print'] };
  return { steps: ['purchase', 'generate', 'print'] };
}

export function lockStaleBefore(now: Date): Date {
  return new Date(now.getTime() - LOCK_MINUTES * 60_000);
}
