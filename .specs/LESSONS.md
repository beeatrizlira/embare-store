# LESSONS - auto-maintained by scripts/lessons.py

> Machine-owned. Do NOT hand-edit. Changes are overwritten on the next `lessons.py` write.
> Canonical state lives in `.specs/lessons.json`. Edit lessons only via the script.
> promote_threshold=2 distinct features · window_days=45 · quarantine_threshold=2

## Confirmed (load these at Specify/Design)

Corroborated across multiple features. Safe to apply as guidance.

_none_

## Candidates (under observation - do NOT load as guidance yet)

Seen once or not yet corroborated. Tracked, not trusted.

### L-001 - Assert every displayed field of a multi-state view in each state that should show it, not only in the happy-path state
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `frontend-components` · harmful: 0
- features: pagamento-pix-parcelado
- evidence: frontend/src/components/CheckoutSuccessPage/index.tsx:54 (M18, PAY-17) (frontend-components)
- last seen: 2026-12-16T21:24:00Z

### L-002 - Phrase screen-reader announcement requirements as an observable structural contract (live region role and politeness) rather than as announcing each change
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `accessibility` · harmful: 0
- features: pagamento-pix-parcelado
- evidence: PAY-26 (accessibility)
- last seen: 2026-12-16T21:24:01Z

## Quarantined (failed when applied - ignore)

A confirmed lesson that recurred alongside failure. Kept for the maintainer to review.

_none_
