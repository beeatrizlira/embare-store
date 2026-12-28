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

### L-003 - Assert the content of what is logged (status and error code present, personal data absent), not only that the logger was called
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `observability` · harmful: 0
- features: processador-asaas
- evidence: M11/I4 backend/src/modules/checkout/application/create-checkout.ts:162 (observability)
- last seen: 2026-12-22T19:34:40Z

### L-004 - Assert the content of what is logged (status and error code present, personal data absent), not only that the logger was called
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `observability` · harmful: 0
- features: processador-asaas
- evidence: ASA-34 (observability)
- last seen: 2026-12-22T19:34:40Z

### L-005 - When the design changes a response field list that the spec states as exhaustive, update the spec AC in the same change
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `api-contract` · harmful: 0
- features: processador-asaas
- evidence: ASA-23 (api-contract)
- last seen: 2026-12-22T19:34:40Z

### L-006 - Specify a removed route as responding like any nonexistent route instead of fixing a status code, because Strapi answers unmatched POSTs with 405
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `routes` · harmful: 0
- features: processador-asaas
- evidence: ASA-37 / T9 Done-when (routes)
- last seen: 2026-12-22T19:34:40Z

### L-007 - When the spec enumerates data that must stay out of a log, assert the absence of every listed item, not only some of them
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `observability` · harmful: 0
- features: processador-asaas
- evidence: M15 backend/src/modules/checkout/application/create-checkout.ts:162 (observability)
- last seen: 2026-12-22T19:42:51Z

### L-008 - When the spec enumerates data that must stay out of a log, assert the absence of every listed item, not only some of them
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `observability` · harmful: 0
- features: processador-asaas
- evidence: ASA-34 (telefone) backend/src/modules/checkout/application/create-checkout.test.ts:270-280 (observability)
- last seen: 2026-12-22T19:42:51Z

### L-009 - Ao confirmar um filtro de API externa num spike, testar cada forma de pagamento (avulsa e parcelada), não só a primeira que funcionou.
- signal: `spec_deviation` · recurrence: 1 feature(s) · harmful: 0
- features: processador-asaas
- evidence: ASA-13
- last seen: 2026-12-22T20:25:52Z

### L-010 - Antes de confiar num filtro de API externa, testar com um id inventado: um filtro ignorado devolve dados de outros registros.
- signal: `spec_deviation` · recurrence: 1 feature(s) · harmful: 0
- features: processador-asaas
- evidence: ASA-13
- last seen: 2026-12-22T21:04:33Z

### L-011 - Asserção de ausência de dado pessoal em log deve olhar todas as chamadas de log e console, com todos os argumentos, não só as linhas com o prefixo da feature; ao corrigir uma, corrija os testes irmãos.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `tests/integration` · harmful: 0
- features: pedidos-admin
- evidence: M7a (tests/integration)
- last seen: 2026-12-28T12:14:47Z

### L-012 - Um critério com alternativas (cancelado ou expirou) exige que o stub do sistema externo consiga produzir cada alternativa.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `tests/integration/support` · harmful: 0
- features: pedidos-admin
- evidence: M18 (tests/integration/support)
- last seen: 2026-12-28T12:14:47Z

### L-013 - Critério de concorrência deve dizer qual mensagem a requisição perdedora recebe.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · harmful: 0
- features: pedidos-admin
- evidence: PED-36
- last seen: 2026-12-28T12:14:47Z

### L-014 - Sem teste de DOM, texto citado em critério deve morar em módulo puro com teste unitário, não escrito direto no componente.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `backend/src/admin` · harmful: 0
- features: pedidos-admin
- evidence: PED-11 (backend/src/admin)
- last seen: 2026-12-28T12:14:47Z

### L-015 - Premissa da spec que o código passa a contrariar deve ser atualizada no mesmo commit.
- signal: `spec_deviation` · recurrence: 1 feature(s) · harmful: 0
- features: pedidos-admin
- evidence: spec.md Assumptions
- last seen: 2026-12-28T12:14:47Z

### L-016 - Requisito de efeito colateral depois do commit exige um fake de transação que exponha se há transação aberta e uma asserção de que o efeito roda fora dela; ler o estado gravado não basta.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `checkout/application` · harmful: 0
- features: emails-pedido
- evidence: validation.md M22 / MAIL-13 / backend/src/modules/checkout/application/testing/fakes.ts:155 (checkout/application)
- last seen: 2026-12-28T14:52:03Z

### L-017 - Componente pai que aplica o estado da conta ao envio (e-mail, campos escondidos) precisa de teste próprio; testar só o filho que avisa o estado não basta.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `frontend/components` · harmful: 0
- features: conta-cliente
- evidence: F13/F18 frontend/src/components/CartPage/index.tsx:64,215 (frontend/components)
- last seen: 2026-12-28T18:21:24Z

### L-018 - Critério que depende de comportamento já existente (token inválido vira convidada) precisa de teste de rota na própria feature; não presuma que o código antigo está coberto.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `tests/integration` · harmful: 0
- features: conta-cliente
- evidence: CONTA-38 sem teste (backend/src/api/pedido/controllers/pedido.ts:49) (tests/integration)
- last seen: 2026-12-28T18:21:24Z

### L-019 - Atrás do servidor do Next o IP visto pelo Strapi é sempre o mesmo; chave de limite com IP e sem e-mail vira balde único da loja, então use o IP real repassado ou um segredo da requisição.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `backend/routes` · harmful: 0
- features: conta-cliente
- evidence: backend/src/api/conta/routes/conta.ts:1 (rateLimit sem email no corpo) (backend/routes)
- last seen: 2026-12-28T18:21:24Z

### L-020 - Texto visível citado na spec deve ser conferido letra por letra contra a spec, não contra o texto atual do componente reaproveitado.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `frontend` · harmful: 0
- features: conta-cliente
- evidence: frontend/src/components/Pagination/index.tsx:87 (Proxima) (frontend)
- last seen: 2026-12-28T18:21:24Z

### L-021 - Premissa da spec que o código passa a contrariar deve ser atualizada no mesmo commit.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · harmful: 0
- features: conta-cliente
- evidence: CONTA-53 backend/src/modules/accounts/infrastructure/strapi/configure-accounts.ts:23
- last seen: 2026-12-28T18:21:24Z

## Quarantined (failed when applied - ignore)

A confirmed lesson that recurred alongside failure. Kept for the maintainer to review.

_none_
