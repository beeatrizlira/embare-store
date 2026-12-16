# Pagamento com Pix e cartão parcelado Validation

**Date**: 2026-12-16
**Spec**: `.specs/features/pagamento-pix-parcelado/spec.md` (37 ACs)
**Diff range**: `0713a50..HEAD` (HEAD = `0aa69c1`, branch `feat/pagamento-pix-parcelado`, 26 commits, 86 files)
**Round**: 2 of at most 3 (re-verification after fix commit `0aa69c1`)
**Verifier**: independent sub-agent (author ≠ verifier)

**Verdict**: PASS ✅

---

## Round history

- **Round 1** (HEAD `24334a4`): FAIL ❌. 36/37 ACs. Mutant M18 survived: the order number was asserted only in the confirmed state, so PAY-17 was half-covered. PAY-26 was flagged as a spec-precision gap ("anunciar cada mudança" cannot be observed). Side note: half-up rounding was caught only at the `Money` level.
- **Fix commit `0aa69c1`**: changes tests and spec only, no production code (`git diff 0aa69c1~1..HEAD` touches `spec.md`, `pricing.test.ts`, `CheckoutSuccessPage/index.test.tsx`). It adds `within(status).getByText(/PED-123/)` to the PAY-18, PAY-21 and PAY-22 page tests and a half-cent `calculateOrderTotals` test. PAY-26 now reads: state text inside a region with `role="status"` and `aria-live="polite"`.
- **Round 2** (this report): both gaps are closed. M18 and the rounding mutants are killed. The 7 new mutations are all killed.

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1-T25 | ✅ Done | tasks.md marks all 25 tasks `✅ Done`. The Round 1 fix is commit `0aa69c1` |

---

## Spec-Anchored Acceptance Criteria

Paths are relative to the repo root. `BU` = `backend/src/modules/checkout`, `BI` = `backend/tests/integration`, `FE` = `frontend/src`. Only `BU/domain/pricing.test.ts` and `FE/components/CheckoutSuccessPage/index.test.tsx` changed since round 1. Their line numbers below are re-derived at HEAD. Every other cited test file is byte-identical to round 1, so those citations still hold (spot-checked at HEAD).

### P1: Escolher a forma de pagamento

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PAY-01 | "Pix" and "Cartão de crédito" options appear, each with its total | `FE/components/PaymentMethodSelector/index.test.tsx:16-17` - `getByRole('radio', { name: /^Pix/ })`, `/^Cartão de crédito/`; `:23-24` - `toHaveAccessibleName(/R\$\s186,00/)`, `/R\$\s195,00/`; `FE/components/CheckoutFlow/index.test.tsx:72` | ✅ PASS |
| PAY-02 | With Pix selected, the discount and the discounted total are shown | `FE/components/PaymentMethodSelector/index.test.tsx:40-41` - `toHaveTextContent(/-\s?R\$\s9,00/)`, `/R\$\s186,00/`; `FE/utils/pixPreview.test.ts:6` - `toEqual({ pixDiscount: 9, pixTotal: 186, cardTotal: 195 })`; `:14` - `toBe(0.01)` | ✅ PASS |
| PAY-03 | "Ir para pagamento" is disabled until a method is chosen | `FE/components/CheckoutFlow/index.test.tsx:66` - `toBeDisabled()`; `:80` - `toBeEnabled()` | ✅ PASS |
| PAY-04 | Missing or invalid `paymentMethod` gives 400 "Escolha a forma de pagamento." | `BI/checkout-session.int.test.ts:39-40` - `status toBe(400)`, `message toBe('Escolha a forma de pagamento.')`; `:50-51` (missing); `BU/domain/payment-method.test.ts:24-25`; `BU/application/create-checkout.test.ts:167-171` | ✅ PASS |

### P1: Pagar com Pix

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PAY-05 | `descontoPix = round(5% × (subtotal − cupom))` in cents (half-up); R$ 200 / R$ 20 / R$ 15 gives R$ 9,00 and R$ 186,00 | `BU/domain/pricing.test.ts:24` - `toEqual({ subtotal: 20000, couponDiscount: 2000, pixDiscount: 900, shipping: 1500, total: 18600 })`; **new** `:41-42` - half-cent R$ 0,10: `pixDiscount.cents toBe(1)`, `total.cents toBe(9)`; `BU/domain/money.test.ts:57`, `:61`; `BU/application/create-checkout.test.ts:74-78` | ✅ PASS |
| PAY-06 | The session accepts only Pix | `BU/infrastructure/stripe/stripe-payment-gateway.test.ts:60` - `toEqual(['pix'])`; `BI/checkout-session.int.test.ts:65-66` | ✅ PASS |
| PAY-07 | QR code valid for 1800 s; session expires in 1860 s | `BU/infrastructure/stripe/stripe-payment-gateway.test.ts:66-67` - `toEqual({ pix: { expires_after_seconds: 1800 } })`, `expires_at toBe(NOW_SECONDS + 1860)`; `BI/checkout-session.int.test.ts:67-70` | ✅ PASS |
| PAY-08 | The order records `paymentMethod` and `pixDiscount` in reais (0 for card) | `BI/checkout-session.int.test.ts:83-84` - `'pix'`, `Number(saved.pixDiscount) toBe(5)`; `:103-104` - `'card'`, `toBe(0)`; `BI/order-repository.int.test.ts:57-92` | ✅ PASS |
| PAY-09 | Total, discount and price sent by the client are ignored | `BU/application/create-checkout.test.ts:191-194`; `BI/payment-regression.int.test.ts:288-293` - `Number(saved.total) toBe(115)`, `unit_amount '10000'` | ✅ PASS |
| PAY-10 | `completed` with `unpaid` keeps "pending_payment" | `BI/stripe-webhook-pix.int.test.ts:50` - `toMatchObject({ status: 'pending_payment', paymentStatus: 'unpaid', stockApplied: false })`; `BU/infrastructure/stripe/stripe-payment-gateway.test.ts:181` - `type toBe('pending')` | ✅ PASS |
| PAY-11 | `completed` with `unpaid` leaves stock unchanged | `BI/stripe-webhook-pix.int.test.ts:58` - `toEqual([3, 3])`; `BU/application/handle-payment-event.test.ts:58-60` | ✅ PASS |
| PAY-12 | `async_payment_succeeded` confirms with stock, coupon and review | `BI/stripe-webhook-pix.int.test.ts:73-77` - `toMatchObject({ status: 'paid', paymentStatus: 'paid', stockApplied: true, needsReview: false })`, stock `[2, 2]`, coupon `toBe(1)`; `BU/infrastructure/stripe/stripe-payment-gateway.test.ts:185` | ✅ PASS |
| PAY-13 | `async_payment_failed` on an unpaid order gives "payment_failed" | `BI/stripe-webhook-pix.int.test.ts:88` - `toMatchObject({ status: 'payment_failed', paymentStatus: 'failed' })`; `BU/domain/payment-transitions.test.ts:13` | ✅ PASS |
| PAY-14 | `expired` on an unpaid order gives "canceled" | `BI/stripe-webhook-pix.int.test.ts:99-100` - `toBe('canceled')`, `toBe('unpaid')`; `BU/domain/payment-transitions.test.ts:20` | ✅ PASS |

### P1: Pagar com cartão parcelado

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PAY-15 | Only card is accepted, with installments enabled | `BU/infrastructure/stripe/stripe-payment-gateway.test.ts:75-76` - `toEqual(['card'])`, `toEqual({ card: { installments: { enabled: true } } })`; `BI/checkout-session.int.test.ts:98-101` | ✅ PASS (the 6x cap and real Brazilian installments need a manual check in Stripe; known context) |
| PAY-16 | `total = subtotal − cupom + frete`, with no Pix discount | `BU/domain/pricing.test.ts:53-54` - `pixDiscount.cents toBe(0)`, `total.cents toBe(19500)`; `BU/application/create-checkout.test.ts:143-144`; `BI/checkout-session.int.test.ts:105` - `toBe(115)` | ✅ PASS |

### P1: Ver o status real depois de pagar

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PAY-17 | The page calls `GET /api/checkout/status/X` **and** shows the order number | Call: `FE/components/CheckoutSuccessPage/index.test.tsx:47` - `getStatus toHaveBeenCalledWith('cs_test_1')`; `FE/services/Strapi/Checkout.test.ts:61` - URL `toMatch(/\/api\/checkout\/status\/cs_test_abc$/)`. Number in every state that has a status: `index.test.tsx:56` (confirmed), **`:66`** (pending), **`:76`** (not completed), **`:91`** (timeout) - `within(status).getByText(/PED-123/)` | ✅ PASS (round-1 gap closed; M18 killed by 3 tests) |
| PAY-18 | While `unpaid` and `pending_payment`: poll every 3 s for up to 60 s, showing "Estamos confirmando seu pagamento" | `FE/hooks/useCheckoutStatus.test.ts:37-42` - 1 call, still 1 at 2,999 ms, 2 at 3,000 ms; `FE/components/CheckoutSuccessPage/index.test.tsx:65` - `within(status).getByText('Estamos confirmando seu pagamento')`; `FE/components/CheckoutSuccessPage/successView.test.ts:11` | ✅ PASS |
| PAY-19 | `paid` or `partially_refunded` shows "Pedido confirmado" with the number | `FE/components/CheckoutSuccessPage/index.test.tsx:55-56` - `getByText('Pedido confirmado')`, `getByText(/PED-123/)`; `FE/components/CheckoutSuccessPage/successView.test.ts:18-19` | ✅ PASS |
| PAY-20 | "Pedido confirmado" empties the cart | `FE/components/CheckoutSuccessPage/index.test.tsx:57` - `clearCart toHaveBeenCalledTimes(1)` | ✅ PASS |
| PAY-21 | Any other state shows "Pagamento não concluído" and a cart link, and keeps the cart | `FE/components/CheckoutSuccessPage/index.test.tsx:75` - text; `:77` - link `href '/carrinho'`; `:78` - `clearCart not.toHaveBeenCalled()`; `FE/components/CheckoutSuccessPage/successView.test.ts:22-27` (payment_failed, canceled/unpaid, refunded) | ✅ PASS |
| PAY-22 | Still pending after 60 s shows the exact delay message | `FE/components/CheckoutSuccessPage/index.test.tsx:86-90` - exact text `'Ainda não recebemos a confirmação do pagamento. Se você já pagou, aguarde alguns minutos e atualize a página.'`; `:92` - cart kept; `FE/hooks/useCheckoutStatus.test.ts:80-83` - `'timeout'` and polling stops | ✅ PASS |
| PAY-23 | Missing session_id, wrong format, or no matching order gives 404 | `BI/checkout-status.int.test.ts:47-48`, `:54-55` - `toBe(404)`; `BU/application/get-checkout-status.test.ts:49` (`''`, `cs_prod_123`, `cs_test_`, `undefined`, 201 chars) | ✅ PASS |
| PAY-24 | A 404 shows "Não encontramos este pedido." | `FE/components/CheckoutSuccessPage/index.test.tsx:100`, `:108-109` - `getByText('Não encontramos este pedido.')`, no call made without a session_id; `FE/services/Strapi/Checkout.test.ts:68` | ✅ PASS |
| PAY-25 | Only `orderNumber`, `status`, `paymentStatus`, `paymentMethod`, `total` | `BU/application/get-checkout-status.test.ts:29` - `toStrictEqual({ ...5 keys, total: 186 })`; `BI/checkout-status.int.test.ts:33` - `toEqual({...5 keys})` | ✅ PASS |
| PAY-26 | The text of each state is inside a region with `role="status"` **and** `aria-live="polite"` (reworded in `0aa69c1`) | Region: `FE/components/CheckoutSuccessPage/index.test.tsx:27` - `screen.getByRole('status')`; `:117` - `toHaveAttribute('aria-live', 'polite')`. Each state's text is queried `within(status)`: confirmed `:55`, confirming `:65`, not completed `:75`, timeout `:87-89`, not found `:100`, `:108` | ✅ PASS (the spec-precision gap is resolved; the outcome is now observable and asserted) |

### Edge cases

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PAY-27 | Stripe failure: order "canceled", 500 "Não foi possível iniciar o pagamento agora." | `BI/checkout-session.int.test.ts:117-121`; `BU/application/create-checkout.test.ts:226-234` (log has the order id and no PII) | ✅ PASS |
| PAY-28 | More than 60 requests per minute from one IP gives 429 | `BI/checkout-status-rate-limit.int.test.ts:23-24` - first 60 give `404`, `statuses[60] toBe(429)` | ✅ PASS |
| PAY-29 | A coupon that zeroes the products makes the Pix discount 0 | `BU/domain/pricing.test.ts:78-79` - `pixDiscount.cents toBe(0)`, `total.cents toBe(1500)` | ✅ PASS |
| PAY-30 | Total ≤ 0 gives 400 "Total do pedido deve ser maior que zero." | `BI/checkout-session.int.test.ts:137-139` - `toBe(400)`, exact message, no session; `BU/domain/pricing.test.ts:94-101` - `toThrow(NonPositiveTotalError)`; `BU/application/create-checkout.test.ts:201-204` | ✅ PASS |

### P1: Manter as garantias atuais do pagamento

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PAY-31 | A duplicate confirmation decrements stock and counts the coupon only once | `BI/payment-regression.int.test.ts:93-97` - one `updated === true`, stock `[1, 1]`, coupon `toBe(1)`; `BI/order-repository.int.test.ts:146-165`; `BU/application/handle-payment-event.test.ts:95-98` | ✅ PASS |
| PAY-32 | No stock: "paid", `needsReview` true, `stockApplied` false, stock unchanged | `BI/payment-regression.int.test.ts:106-107`; `BI/checkout-write-adapters.int.test.ts:85-96`; `BU/application/handle-payment-event.test.ts:107-110` | ✅ PASS |
| PAY-33 | Coupon over its limit sets `needsReview` true | `BI/payment-regression.int.test.ts:122-123`; `BU/application/handle-payment-event.test.ts:124-129` | ✅ PASS |
| PAY-34 | Full refund returns stock only if `stockApplied`, and releases the coupon | `BI/payment-regression.int.test.ts:135-137`, `:145-146`; `BU/application/handle-payment-event.test.ts:185-186`, `:197-198`, `:208-210` | ✅ PASS |
| PAY-35 | Partial refund gives "partially_refunded" with stock unchanged | `BI/payment-regression.int.test.ts:156-157`; `BU/application/handle-payment-event.test.ts:220-221` | ✅ PASS |
| PAY-36 | A failure or expiry event on a paid order keeps it paid | `BI/payment-regression.int.test.ts:162-171`; `BU/domain/payment-transitions.test.ts:49-52`; `BU/application/handle-payment-event.test.ts:166-168` | ✅ PASS |
| PAY-37 | Confirmation without review schedules the shipping label | `BI/payment-regression.int.test.ts:191-192`, `:209-211`; `BU/application/handle-payment-event.test.ts:86` | ✅ PASS |

**Status**: ✅ All 37 ACs are covered and match the spec outcome. 0 spec-precision gaps (the PAY-26 gap was resolved by the spec rewording and is backed by the `aria-live` assertion plus the `within(status)` state-text assertions).

**Payload/conjunction rule**: Stripe params are asserted with `toEqual` and the status body with `toStrictEqual`/`toEqual`. Persisted orders use `toMatchObject` plus `Number(...)`. Both halves of PAY-17 (call and number) and PAY-26 (role and aria-live) are now asserted.

---

## Discrimination Sensor

Scratch: temporary `git worktree` at `/tmp/claude-1000/s/752083685494/scratchpad/wt2` (detached HEAD `0aa69c1`), with `node_modules`, `backend/node_modules` and `frontend/node_modules` symlinked from the real repo. A script applied each mutation as an exact single-occurrence replacement, ran the tests, and restored the file with `git checkout -- <file>`. The worktree was then removed (`git worktree remove --force`) and pruned (`git worktree prune`).
Baseline `git status --porcelain` before the sensor: `?? .specs/LESSONS.md`, `?? .specs/features/pagamento-pix-parcelado/validation.md`, `?? .specs/lessons.json`, `?? CHECKLIST-LANCAMENTO.md`. It was identical after cleanup (`diff` empty). `git stash` was not used.

| # | File:line (src) | Description | Tests run | Killed? |
| - | --------------- | ----------- | --------- | ------- |
| M18 (re-run) | `frontend/src/components/CheckoutSuccessPage/index.tsx:54` | `{status ? …}` changed to `{status && view === 'confirmed' ? …}` (number shown only when confirmed) | frontend (42) | ✅ Killed: 3 failed (PAY-18, PAY-21, PAY-22 page tests) |
| M1 (re-run) | `backend/src/modules/checkout/domain/money.ts:30` | Half-up rounding changed to truncation in `percent()` | backend unit (126) | ✅ Killed: 2 failed (`money.test` half-cent, **`pricing.test` PAY-05 half-cent**) |
| M1-p | same as M1 | M1 run against `pricing.test.ts` only, to show the use-level test catches it alone | `pricing.test.ts` (9) | ✅ Killed: 1 failed (PAY-05 half-cent) |
| M24 | `backend/src/modules/checkout/domain/pricing.ts:25` | Bypass `Money.percent`: Pix discount = `floor(cents × 500 / 10000)` computed in pricing (truncation the `Money` test cannot see) | backend unit (126) | ✅ Killed: 1 failed (PAY-05 half-cent) |
| F1 | `frontend/src/components/CheckoutSuccessPage/successView.ts:15` | `status !== 'pending_payment'` dropped from the not-completed check, so canceled/unpaid keeps polling | frontend (42) | ✅ Killed: 2 failed (PAY-21 successView canceled/unpaid, hook stops polling) |
| F2 | `backend/src/modules/checkout/application/get-checkout-status.ts:32` | `total` returned in cents instead of reais | backend unit (126) | ✅ Killed: 1 failed (PAY-25 `toStrictEqual`) |
| F3 | `backend/src/modules/checkout/infrastructure/stripe/stripe-payment-gateway.ts:81` | `completed`/`async_payment_succeeded` always mapped to `'paid'`, ignoring `payment_status` | backend unit (126) | ✅ Killed: 1 failed (PAY-10) |
| F4 | `backend/src/modules/checkout/application/handle-payment-event.ts:62` | Coupon usage registration skipped on confirmation | backend unit (126) | ✅ Killed: 4 failed (PAY-12, PAY-31, PAY-33, PAY-35) |
| F5 | `frontend/src/hooks/useCheckoutStatus.ts:41` | Polling continues after `timeout` | frontend (42) | ✅ Killed: 1 failed (PAY-22 hook "esgota o tempo e para") |

**Sensor depth**: P0-full (payments). Manual fault injection; no mutation tooling is configured. Round 2 ran 9 mutations: 2 re-runs required by the round-1 gaps (M18, M1), 1 isolation run (M1-p), 1 new pricing-level rounding mutant (M24) and 5 fresh behavior-level mutations (F1-F5) on the backend module, Stripe adapter, hook and success page. Round 1 killed 22 of its 23 mutations; the one survivor, M18, is now killed.
**Result**: 9/9 killed. PASS ✅

---

## Code Quality

| Principle | Status |
| --------- | ------ |
| Minimum code | ✅ The fix commit adds 15 lines of tests and one spec line. No production change |
| Surgical changes | ✅ Only the three files named by the fix plan and lessons were touched |
| No scope creep | ✅ |
| Matches patterns | ✅ The new assertions reuse the existing `within(status)` and `Money.fromCents` idioms |
| Spec-anchored outcome check (asserted values match spec) | ✅ |
| Per-layer Coverage Expectation met (domain 1:1 ACs; routes happy+edge+error) | ✅ Unchanged from round 1 |
| Every test maps to a spec requirement, no unclaimed tests | ✅ The new test is labelled PAY-05 |
| Documented guidelines followed: tasks.md Test Coverage Matrix | ✅ |

Observation carried over from round 1 (no AC, not a gap): `frontend/src/components/CartPage/index.tsx:78`, the glue that passes `paymentMethod` to `createCheckoutSession`, has no direct test. Both sides of the wiring are covered, and a regression fails safe: the backend answers 400 (PAY-04).

---

## Edge Cases

- [x] PAY-27: on a Stripe failure the order is canceled and the API returns 500 with a generic message. The log has the order id and no PII
- [x] PAY-28: the 61st status request from one IP within a minute gets 429
- [x] PAY-29: a coupon that zeroes the products gives a Pix discount of 0
- [x] PAY-30: a total of 0 returns 400 with the exact message. A negative total cannot happen because `Money.minus` stops at 0

---

## Gate Check

- **Gate command**: Build gate from tasks.md, run as separate commands at HEAD `0aa69c1`
- **Results**:

| Command | Exit | Result |
| ------- | ---- | ------ |
| `npm --prefix backend run typecheck` | 0 | clean |
| `npm --prefix backend run test:unit` | 0 | 9 files, 126 passed, 0 failed, 0 skipped |
| `npm --prefix backend run test:integration` | 0 | 9 files, 64 passed, 0 failed, 0 skipped (real Postgres `embare-store-test-pg` on 127.0.0.1:54329) |
| `npm --prefix frontend run lint` | 0 | 0 errors, 1 warning (`components/AddressForm/index.tsx:85`, `react-hooks/incompatible-library`; pre-existing, outside the diff) |
| `npm --prefix frontend run typecheck` | 0 | clean |
| `npm --prefix frontend run test` | 0 | 7 files, 42 passed, 0 failed, 0 skipped |

- **Test count before feature**: 0 (this feature introduced the Vitest setups)
- **Test count after feature**: 232 (126 + 64 + 42). Round 1 had 231; the fix commit added the PAY-05 half-cent test
- **Delta**: +232 (+1 vs round 1; no test removed, no assertion weakened)
- **Skipped tests**: none
- **Failures**: none
- Known, outside the feature: `next build` fails at prerender (`components/Search` uses `useSearchParams` without Suspense). Real 6x installments in Stripe Brazil need a manual check in test mode.

---

## Fix Plans

None. Round-1 Fix 1 (PAY-17 / M18) is resolved by `0aa69c1` and verified above.

---

## Requirement Traceability Update

| Requirement | Previous Status | New Status |
| ----------- | --------------- | ---------- |
| PAY-01 .. PAY-16 | ✅ Verified (round 1) | ✅ Verified |
| PAY-17 | ❌ Needs Fix (test gap) | ✅ Verified |
| PAY-18 .. PAY-25 | ✅ Verified (round 1) | ✅ Verified |
| PAY-26 | ✅ Verified (⚠️ spec-precision gap) | ✅ Verified (spec reworded, gap resolved) |
| PAY-27 .. PAY-37 | ✅ Verified (round 1) | ✅ Verified |

(The Verifier did not edit spec.md. The orchestrator updates traceability.)

---

## Summary

**Overall**: ✅ Ready

**Spec-anchored check**: 37/37 ACs match the spec outcome | 0 spec-precision gaps
**Sensor**: 9/9 mutations killed in round 2 (M18 re-run killed; rounding caught at both the `Money` and `calculateOrderTotals` levels)
**Gate**: 232 passed, 0 failed, 0 skipped. All 6 commands exit 0

**What works**: Everything listed in round 1. In addition, the order number is now asserted in the confirmed, pending, not-completed and timeout states. PAY-26 is an observable contract (`role="status"` plus `aria-live="polite"`, with each state's text inside the region). Half-up rounding of the Pix discount is pinned at the pricing level.

**Issues found**: none.

**Next steps**: The orchestrator updates spec.md traceability to Verified. Then do the manual Stripe test-mode check for 6x installments (known context, outside automated validation).
