# Troca do processador de pagamento: Stripe → Asaas — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/processador-asaas/design.md`
**Status**: Draft
**Branch**: `feat/processador-asaas` (local; push só com autorização)

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `.specs/STATE.md` AD-005 (Vitest; unitários com fakes; integração em Postgres real), `backend/vitest.config.ts`, `backend/vitest.integration.config.ts`, `frontend/package.json`. Amostras: `backend/src/modules/checkout/**/*.test.ts`, `backend/tests/integration/*.int.test.ts`, `frontend/src/**/*.test.tsx`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Backend domínio (`modules/*/domain`) | unit | Todos os ramos; 1:1 com os ACs; todos os edge cases listados | `backend/src/modules/**/domain/*.test.ts` | `npm --prefix backend run test:unit` |
| Backend aplicação (`modules/*/application`) | unit | Todos os ramos com fakes em memória; 1:1 com os ACs | `backend/src/modules/**/application/*.test.ts` | `npm --prefix backend run test:unit` |
| Backend portas (`ports.ts`) | none | - (typecheck) | - | `npm --prefix backend run typecheck` |
| Backend adaptador Asaas | unit | Corpo enviado por método; cada classe de erro HTTP; token; cada evento; soma de cobranças e estornos | `backend/src/modules/**/infrastructure/asaas/*.test.ts` | `npm --prefix backend run test:unit` |
| Backend adaptadores Strapi | integration | Caminhos principais de consulta e escrita + erros, em Postgres real | `backend/tests/integration/**/*.int.test.ts` | `npm --prefix backend run test:integration` |
| Backend rotas/controllers | integration | Todas as rotas no escopo: sucesso + edge cases + erros, via HTTP | `backend/tests/integration/**/*.int.test.ts` | `npm --prefix backend run test:integration` |
| Backend schema, config, docs | none | - (build gate) | - | build gate |
| Frontend hooks e serviços | unit | Todos os ramos; 1:1 com os ACs | `frontend/src/**/*.test.ts` | `npm --prefix frontend run test` |
| Frontend componentes | unit (Testing Library) | Cada estado visível dos ACs; papéis acessíveis | `frontend/src/**/*.test.tsx` | `npm --prefix frontend run test` |

## Gate Check Commands

> Generated from codebase - confirm before Execute. Integração exige `docker compose -f backend/docker-compose.test.yml up -d`.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Tarefas só com testes unitários | `npm --prefix backend run test:unit` ou `npm --prefix frontend run test` |
| Full | Tarefas com testes de integração | `npm --prefix backend run typecheck && npm --prefix backend run test:unit && npm --prefix backend run test:integration` |
| Build | Fim de fase, config, schema ou docs | `npm --prefix backend run typecheck && npm --prefix backend run test:unit && npm --prefix backend run test:integration && npm --prefix frontend run lint && npm --prefix frontend run typecheck && npm --prefix frontend run test` |

---

## Execution Plan

Fases em sequência; tarefas em ordem dentro de cada fase. Até a Phase 3, Stripe e Asaas convivem no código. Cada tarefa deixa a suíte verde. O Stripe só sai na Phase 4.

### Phase 1: Domínio e adaptador Asaas

Tudo aditivo; nada ligado ao Strapi ainda.

```
T1 → T2 → T3 → T4 → T5
```

### Phase 2: Persistência

```
T5 → T6
```

### Phase 3: Troca dos fluxos

```
T6 → T7 → T8 → T9 → T10
```

### Phase 4: Remoção do Stripe

```
T10 → T11 → T12
```

### Phase 5: Frontend e documentação

```
T12 → T13 → T14 → T15
```

---

## Task Breakdown

### T1: Criar a reconciliação de pagamento no domínio

**What**: Função pura `reconcilePayment(snapshot, signal)` e os tipos `PaymentSnapshot` e `NoticeSignal`, com as cinco regras do design, na ordem.
**Where**: `backend/src/modules/checkout/domain/payment-reconciliation.ts`
**Depends on**: None
**Reuses**: `Money`, `PaymentEventType`
**Requirement**: ASA-13, ASA-14, ASA-27, ASA-28, ASA-29, ASA-30

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Estorno ≥ cobrado (> 0) → `refunded`; 0 < estorno < cobrado → `partially_refunded`
- [x] Cobrado > 0 sem estorno → `paid` para qualquer sinal, inclusive `closed` (ASA-29, ASA-30)
- [x] Nada cobrado: `closed` → `expired`; `paid` e `refund` → `ignored` (ASA-14)
- [x] O domínio não importa Strapi, `fetch`, `process.env` nem relógio
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 8 testes novos passam, os existentes inalterados

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): adiciona reconciliação de pagamento no domínio`

---

### T2: Criar o cliente HTTP do Asaas

**What**: `asaasRequest` com base URL por ambiente, headers `access_token` e `User-Agent`, timeout por `AbortSignal.timeout`, e as classes de erro `PaymentProviderRejectedError` (400) e `PaymentProviderUnavailableError` (401, 403, 5xx, timeout, rede, JSON inválido), adicionadas a `ports.ts`.
**Where**: `backend/src/modules/checkout/infrastructure/asaas/asaas-http.ts`
**Depends on**: T1
**Reuses**: padrão de `fetch` de `backend/src/services/melhorEnvio.ts`
**Requirement**: ASA-32, ASA-33, ASA-34

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `sandbox` usa `https://api-sandbox.asaas.com/v3`; `production` usa `https://api.asaas.com/v3`
- [x] 400 vira `PaymentProviderRejectedError` com os `errors[].code` na mensagem
- [x] 401, 500, timeout e falha de rede viram `PaymentProviderUnavailableError` com o status HTTP ou a causa
- [x] A mensagem de nenhum erro contém a chave de API nem o corpo enviado (teste com chave e CPF marcadores)
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 7 testes novos passam, os existentes inalterados

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): adiciona cliente http do asaas`

---

### T3: Implementar a criação de checkout no AsaasPaymentGateway

**What**: Classe `AsaasPaymentGateway` com `createCheckout(input: CheckoutRequest): Promise<CreatedCheckout>`; os tipos `CheckoutRequest`, `CheckoutCustomer` e `CreatedCheckout` entram em `ports.ts` ao lado dos tipos do Stripe.
**Where**: `backend/src/modules/checkout/infrastructure/asaas/asaas-payment-gateway.ts`
**Depends on**: T2
**Reuses**: `asaasRequest` (T2), `Money.toReais`
**Requirement**: ASA-01, ASA-02, ASA-07, ASA-08, ASA-20

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Pix: `billingTypes: ["PIX"]`, `chargeTypes: ["DETACHED"]`, `minutesToExpire: 30`, sem `installment`
- [x] Cartão: `billingTypes: ["CREDIT_CARD"]`, `chargeTypes: ["DETACHED","INSTALLMENT"]`, `installment.maxInstallmentCount: 6`, `minutesToExpire: 1440`
- [x] Soma de `items[].value` igual ao total em centavos, em caso com desconto Pix e rateio de centavos
- [x] `externalReference` igual ao id do pedido; `successUrl` e `expiredUrl` = `{STORE_PUBLIC_URL}/checkout/sucesso?pedido={token}`; `cancelUrl` = `{STORE_PUBLIC_URL}/carrinho`
- [x] `customerData` com CPF, telefone e CEP só com dígitos
- [x] Resposta sem `id` ou `link` lança `PaymentProviderUnavailableError`
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 7 testes novos passam, os existentes inalterados

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): cria checkout pix e cartão 6x no asaas`

---

### T4: Implementar a leitura do aviso do webhook

**What**: Método `parseNotice(body, token): PaymentNotice` no `AsaasPaymentGateway`; `PaymentNotice` e `InvalidWebhookTokenError` entram em `ports.ts`.
**Where**: `backend/src/modules/checkout/infrastructure/asaas/asaas-payment-gateway.ts` (modify)
**Depends on**: T3
**Reuses**: `node:crypto` (`timingSafeEqual`, `createHash`)
**Requirement**: ASA-11, ASA-12, ASA-16

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Token ausente, vazio, de tamanho diferente ou errado lança `InvalidWebhookTokenError`
- [x] A comparação usa `timingSafeEqual` sobre SHA-256 dos dois valores (teste espiona o import)
- [x] `CHECKOUT_PAID` → `paid`; `CHECKOUT_EXPIRED` e `CHECKOUT_CANCELED` → `closed`; `PAYMENT_REFUNDED` e `PAYMENT_PARTIALLY_REFUNDED` → `refund`; outro evento → `ignored`
- [x] `checkoutId` vem de `checkout.id` ou `payment.checkoutSession`; `orderId` vem de `externalReference` só quando é inteiro positivo
- [x] Corpo malformado (não objeto, sem `event`) vira `ignored`, sem exceção
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 9 testes novos passam, os existentes inalterados

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): lê e autentica o webhook do asaas`

---

### T5: Implementar a consulta das cobranças do checkout

**What**: Método `fetchPaymentSnapshot(checkoutId): Promise<PaymentSnapshot>` que chama `GET /payments?checkoutSession=…&limit=100` com timeout de 5 s e soma o cobrado e o estornado conforme o design.
**Where**: `backend/src/modules/checkout/infrastructure/asaas/asaas-payment-gateway.ts` (modify)
**Depends on**: T4
**Reuses**: `asaasRequest` (T2), `Money.fromReais`
**Requirement**: ASA-13, ASA-17, ASA-18

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cartão em 6 cobranças `CONFIRMED` soma o total; Pix `RECEIVED` soma o valor
- [x] `PENDING`, `OVERDUE`, `AWAITING_RISK_ANALYSIS` e `deleted: true` não contam como cobrado
- [x] `REFUNDED` soma o valor da cobrança no estornado; nas demais, só `refunds[]` com `status: DONE` (o `AWAITING_CRITICAL_ACTION_AUTHORIZATION` visto no sandbox não conta)
- [x] `hasMore: true` e erro HTTP lançam `PaymentProviderUnavailableError`
- [x] O `checkoutId` vai codificado na query (teste com caractere especial)
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 7 testes novos passam, os existentes inalterados

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): consulta cobranças do checkout no asaas`

---

### T6: Adicionar checkout e token público ao pedido

**What**: Campos `paymentCheckoutId` (string, unique) e `publicToken` (string, unique, private) no Pedido. `StrapiOrderRepository.create` gera o token com `randomBytes(16).toString('base64url')` e o devolve em `CreatedOrder`. Novos métodos `attachCheckout`, `findByCheckout` e `findByPublicToken`, e `OrderSnapshot.paymentCheckoutId`. Os métodos do Stripe continuam.
**Where**: `backend/src/modules/checkout/infrastructure/strapi/order-repository.ts`
**Depends on**: T5
**Reuses**: `findOne`, `toSnapshot`
**Requirement**: ASA-19, ASA-41

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Pedido criado tem `publicToken` de 22 caracteres `[A-Za-z0-9_-]`, e dois pedidos têm tokens diferentes
- [x] `publicToken` não aparece em `GET /api/me/pedidos` (atributo `private`)
- [x] `findByCheckout` acha por `paymentCheckoutId` e, sem ele, por `orderId`; devolve `null` quando nenhum bate
- [x] `findByPublicToken` acha o pedido e devolve `null` para token inexistente
- [x] Gate check passes: `npm --prefix backend run typecheck && npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: ≥ 6 testes de integração novos passam, os existentes inalterados

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(pedido): adiciona checkout e token público ao pedido`

---

### T7: Criar o checkout pelo Asaas

**What**: `CreateCheckout` passa a depender de `CheckoutOpener` (`createCheckout`), usa `publicToken` e `customer` e grava com `attachCheckout`. `PaymentProviderRejectedError` vira `InvalidCheckoutInputError('Confira nome, CPF, celular e endereço e tente novamente.')` e qualquer outro erro vira `PaymentUnavailableError('Não foi possível iniciar o pagamento. Tente novamente.')`; nos dois casos o pedido é cancelado. O container monta o `AsaasPaymentGateway`, validando `ASAAS_API_KEY`, `ASAAS_ENVIRONMENT`, `ASAAS_WEBHOOK_TOKEN` (≥ 32) e `STORE_PUBLIC_URL` (https). O controller responde 502 para pagamento indisponível e 500 "Pagamento indisponível no momento." para configuração ausente. Também entram `tests/integration/support/asaas-stub.ts`, que intercepta `fetch` para `*.asaas.com`, e o setup registrado no `vitest.integration.config.ts`; as variáveis `ASAAS_*` e `STORE_PUBLIC_URL` entram em `setup/env.ts`. O teste de sessão e as asserções de linhas da regressão passam a ler o stub do Asaas.
**Where**: `backend/src/modules/checkout/application/create-checkout.ts`
**Depends on**: T6
**Reuses**: `CreateCheckout.openSession`, `melhor-envio-stub.ts`
**Requirement**: ASA-01, ASA-02, ASA-03, ASA-07, ASA-08, ASA-32, ASA-33, ASA-39, ASA-40, ASA-42

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Unitário: rejeição → 400 com a mensagem do ASA-33 e pedido cancelado; indisponível → `PaymentUnavailableError` com a mensagem do ASA-32 e pedido cancelado
- [x] Integração `POST /api/checkout/session` Pix e cartão: corpo enviado ao stub conforme ASA-01/ASA-07, resposta 200 com `checkoutUrl` do stub, pedido `pending_payment`/`unpaid` com `paymentCheckoutId`
- [x] Integração: stub com 503 → 502 e pedido `canceled`; stub com 400 → 400 e pedido `canceled`
- [x] Integração: sem `ASAAS_API_KEY`, com `ASAAS_WEBHOOK_TOKEN` de 31 caracteres ou com `STORE_PUBLIC_URL=http://localhost:3000` → 500 "Pagamento indisponível no momento." e log com o nome da variável
- [x] `cancelUrl` enviado é `{STORE_PUBLIC_URL}/carrinho` (ASA-42: o carrinho não é limpo pelo backend)
- [x] Gate check passes: `npm --prefix backend run typecheck && npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: ≥ 2 unitários e ≥ 6 de integração novos passam; nenhum teste removido sem substituto

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(checkout): cria o pagamento pelo checkout do asaas`

---

### T8: Implementar o caso de uso HandlePaymentNotice

**What**: Novo caso de uso que recebe `PaymentNotice`, acha o pedido com `findByCheckout`, chama `fetchPaymentSnapshot`, decide com `reconcilePayment` e aplica com a lógica atual de `confirm` e `refund`. Acrescenta a revisão "Valor pago diferente do total do pedido." quando o cobrado difere do total. `HandlePaymentEvent` continua no código até T9. O fake de gateway em `testing/fakes.ts` ganha snapshots configuráveis.
**Where**: `backend/src/modules/checkout/application/handle-payment-notice.ts`
**Depends on**: T7
**Reuses**: `HandlePaymentEvent.confirm` e `refund`, `reconcilePayment` (T1)
**Requirement**: ASA-04, ASA-05, ASA-06, ASA-09, ASA-13, ASA-14, ASA-15, ASA-16, ASA-17, ASA-18, ASA-25, ASA-26, ASA-27, ASA-28, ASA-29, ASA-30, ASA-31, ASA-41

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `ignored` não consulta o gateway nem o repositório; pedido inexistente → sem mudança (ASA-16)
- [x] Erro do `fetchPaymentSnapshot` sobe sem alterar o pedido (ASA-17)
- [x] `paid` com cobrado igual ao total baixa estoque e cupom uma vez e agenda etiqueta; repetido não aplica de novo (ASA-15, ASA-25, ASA-31)
- [x] `paid` com cobrado diferente do total → pago, `needsReview` com a nota do ASA-18, sem etiqueta
- [x] Falta de estoque → pago, `stockApplied: false`, revisão (ASA-26)
- [x] Estorno total devolve estoque e libera cupom; parcial só muda para `partially_refunded` (ASA-27, ASA-28)
- [x] `closed` sem cobrança → `canceled`; `closed` com pedido pago → continua pago (ASA-05, ASA-06, ASA-29)
- [x] Pedido achado só por `orderId` usa o `paymentCheckoutId` gravado para consultar (ASA-41)
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 12 testes novos passam, os existentes inalterados

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): aplica avisos de pagamento reconsultando o asaas`

---

### T9: Ligar o webhook do Asaas e remover o do Stripe

**What**: Rota `POST /asaas/webhook` (`auth: false`, sem rate limit) e controller `asaasWebhook`: token inválido → 401 "Token do webhook inválido."; configuração ausente → 500; erro do Asaas → 500; sucesso → 200 `{ received, handled, updated }`. Saem a rota `/stripe/webhook`, o controller `stripeWebhook`, `getWebhookRawBody` e o `HandlePaymentEvent` com os testes dele. O teste `stripe-webhook-pix.int.test.ts` vira `asaas-webhook.int.test.ts`, e a suíte de regressão passa a disparar avisos do Asaas com o stub de cobranças.
**Where**: `backend/src/api/pedido/controllers/pedido.ts`
**Depends on**: T8
**Reuses**: `asaas-stub.ts` (T7), cenários de `payment-regression.int.test.ts`
**Requirement**: ASA-04, ASA-05, ASA-06, ASA-09, ASA-11, ASA-14, ASA-15, ASA-16, ASA-17, ASA-25, ASA-26, ASA-27, ASA-28, ASA-29, ASA-30, ASA-37

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Sem header e com token errado → 401, pedido inalterado (ASA-11)
- [x] `CHECKOUT_PAID` com cobrança `RECEIVED` no stub → pedido pago, estoque baixado; com cobrança `PENDING` → 200 e pedido inalterado (ASA-14)
- [x] Stub da consulta com 503 → 500 e pedido inalterado (ASA-17)
- [x] `CHECKOUT_EXPIRED` → `canceled`; depois `CHECKOUT_PAID` com Pix recebido → pago (ASA-30)
- [x] Cenários da regressão verdes com o Asaas: duplicado, falta de estoque, cupom no limite, estorno total e parcial, expiração depois de pago
- [x] `POST /api/stripe/webhook` → 404 (ASA-37). Spec-precision gap: o Strapi responde 405 a qualquer POST sem rota (a rota GET coringa de arquivos estáticos casa com o caminho); o teste compara com uma rota inexistente
- [x] Gate check passes: `npm --prefix backend run typecheck && npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: ≥ 6 testes de integração novos passam; cenários da regressão em número igual ou maior

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(pedido): recebe webhook do asaas e remove o do stripe`

---

### T10: Consultar o status do pedido pelo token público

**What**: `GetCheckoutStatus` valida `^[A-Za-z0-9_-]{22}$` e busca com `findByPublicToken`; a rota vira `GET /checkout/status/:token`, com o mesmo rate limit.
**Where**: `backend/src/modules/checkout/application/get-checkout-status.ts`
**Depends on**: T9
**Reuses**: `CheckoutNotFoundError`, rate limit `checkout-status`
**Requirement**: ASA-21, ASA-22, ASA-23, ASA-24, ASA-43

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Unitário: formato inválido e token inexistente → `CheckoutNotFoundError`
- [x] Integração: token do pedido criado → 200 só com `orderNumber`, `status`, `paymentStatus`, `paymentMethod` e `total` (ASA-23)
- [x] Integração: token inventado → 404; um id `cs_test_…` do Stripe → 404
- [x] Integração: 61ª consulta no mesmo minuto → 429 (ASA-24, ASA-43)
- [x] Gate check passes: `npm --prefix backend run typecheck && npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: ≥ 2 unitários e ≥ 3 de integração passam; nenhum removido sem substituto

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(checkout): consulta status do pedido pelo token público`

---

### T11: Remover o adaptador e a dependência do Stripe

**What**: Saem `infrastructure/stripe/`, `tests/integration/support/stripe-fake.ts`, `tests/integration/setup/stripe.ts` e as variáveis `STRIPE_*` de `setup/env.ts`. Saem também os tipos do Stripe em `ports.ts` (`SessionRequest`, `CreatedSession`, `parseWebhook`, `InvalidWebhookSignatureError`), e `PaymentGateway` fica com o formato do design. `npm uninstall stripe`. Um teste de unidade garante que `package.json` não tem `stripe` e que nenhum arquivo de `src/` cita `stripe` (ignorando maiúsculas).
**Where**: `backend/src/modules/checkout/application/ports.ts`
**Depends on**: T10
**Reuses**: NONE
**Requirement**: ASA-35, ASA-36

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `grep -ri stripe backend/src backend/tests backend/package.json` só acha o teste de ausência. Spec-precision gap: na T11 o grep ainda acha os campos e métodos que a T12 remove (`schema.json`, `order-repository.ts` e o teste dele) e os testes de integração que conferem ausência (ASA-37, id `cs_test_` → 404, resposta sem `stripeCheckoutSessionId`); a busca ampla em `src/` entra no teste de ausência na T12
- [x] O backend sobe sem nenhuma variável `STRIPE_*`
- [x] Gate check passes: `npm --prefix backend run typecheck && npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: os testes do adaptador Stripe saem; o total cai exatamente por esse número; o teste de ausência entra

**Tests**: unit
**Gate**: full
**Status**: ✅ Done

**Commit**: `refactor(checkout): remove o stripe do backend`

---

### T12: Remover os campos do Stripe do pedido

**What**: Saem `stripeCheckoutSessionId`, `stripePaymentIntentId`, `stripeCustomerId` e `stripePaymentMethod` do schema do Pedido. Saem também `attachSession`, `findBySessionId`, `findByPaymentRefs`, `refsData` e o parâmetro `refs` de `applyTransition` no repositório, com os testes de integração que os usavam. Os pedidos de teste do Stripe no banco de desenvolvimento local são apagados (só o banco local `embare-store-dev-pg`).
**Where**: `backend/src/api/pedido/content-types/pedido/schema.json`
**Depends on**: T11
**Reuses**: NONE
**Requirement**: ASA-38

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste de integração: os atributos do content type Pedido não têm nenhum nome com prefixo `stripe`
- [x] `applyTransition` continua condicional e idempotente (testes do repositório verdes)
- [x] Gate check passes: `npm --prefix backend run typecheck && npm --prefix backend run test:unit && npm --prefix backend run test:integration && npm --prefix frontend run lint && npm --prefix frontend run typecheck && npm --prefix frontend run test`
- [x] Test count: ≥ 1 teste novo; testes removidos só os dos métodos removidos

**Tests**: integration
**Gate**: build
**Status**: ✅ Done

**Commit**: `refactor(pedido): remove campos do stripe do pedido`

---

### T13: Consultar o status pelo token no cliente do frontend

**What**: `getCheckoutStatus(token)` e `useCheckoutStatus(token)` com o novo nome de parâmetro; os testes trocam `session_id` e `cs_test_…` por um token de 22 caracteres.
**Where**: `frontend/src/hooks/useCheckoutStatus.ts`
**Depends on**: T12
**Reuses**: `frontend/src/services/Strapi/Checkout.ts`
**Requirement**: ASA-21, ASA-22

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Sem token → `not_found` sem chamar a API; 404 → `not_found`
- [x] A URL chamada é `/api/checkout/status/<token>` codificado
- [x] Gate check passes: `npm --prefix frontend run test`
- [x] Test count: testes do hook e do serviço em número igual ou maior

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `refactor(frontend): consulta status do pedido pelo token`

---

### T14: Ler o pedido da URL na página de sucesso

**What**: `CheckoutSuccessPage` lê `?pedido=`. Os testes da página trocam `session_id` por `pedido`, e o teste existente do "em até 6x sem juros" no `PaymentMethodSelector` passa a citar o ASA-10.
**Where**: `frontend/src/components/CheckoutSuccessPage/index.tsx`
**Depends on**: T13
**Reuses**: `successView.ts`
**Requirement**: ASA-10, ASA-21, ASA-22

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Com `?pedido=<token>` a página consulta o token e mostra "confirmando" e depois "confirmado"
- [x] Sem `pedido` mostra "pedido não encontrado"; `?session_id=` sozinho também
- [x] `grep -ri stripe frontend/src` não acha nada
- [x] Gate check passes: `npm --prefix frontend run lint && npm --prefix frontend run typecheck && npm --prefix frontend run test`
- [x] Test count: testes da página em número igual ou maior

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(frontend): página de sucesso acha o pedido pelo token`

---

### T15: Documentar a configuração do Asaas

**What**: `backend/.env.example` troca as variáveis `STRIPE_*` por `ASAAS_API_KEY`, `ASAAS_ENVIRONMENT`, `ASAAS_WEBHOOK_TOKEN` e `STORE_PUBLIC_URL`, com comentários curtos:
- chave entre aspas simples;
- token com pelo menos 32 caracteres;
- URL https; em desenvolvimento, túnel.

O `backend/.env` local não é tocado pelo commit.
**Where**: `backend/.env.example`
**Depends on**: T14
**Reuses**: NONE
**Requirement**: ASA-36, ASA-39

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `.env.example` sem `STRIPE_`, com as quatro variáveis do Asaas
- [x] Gate check passes: `npm --prefix backend run typecheck && npm --prefix backend run test:unit && npm --prefix backend run test:integration && npm --prefix frontend run lint && npm --prefix frontend run typecheck && npm --prefix frontend run test`
- [x] Test count: total igual ao de T14

**Tests**: none
**Gate**: build
**Status**: ✅ Done

**Commit**: `docs(backend): documenta variáveis do asaas`

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3 → Phase 4 → Phase 5

Phase 1:  T1 → T2 → T3 → T4 → T5
Phase 2:  T6
Phase 3:  T7 → T8 → T9 → T10
Phase 4:  T11 → T12
Phase 5:  T13 → T14 → T15
```

Execução estritamente sequencial.

---

## Task Granularity Check

| Task | Scope | Status |
| ---- | ----- | ------ |
| T1: reconciliação | 1 função pura | ✅ Granular |
| T2: cliente HTTP | 1 função + 2 classes de erro | ✅ Granular |
| T3: createCheckout | 1 método | ✅ Granular |
| T4: parseNotice | 1 método | ✅ Granular |
| T5: fetchPaymentSnapshot | 1 método | ✅ Granular |
| T6: campos + repositório | 1 adaptador, schema de apoio | ⚠️ Coeso (campos e métodos que os usam) |
| T7: criar checkout pelo Asaas | 1 fluxo: caso de uso + composição + controller + stub | ⚠️ Coeso: trocar a porta exige ligar o adaptador junto para a suíte ficar verde |
| T8: HandlePaymentNotice | 1 caso de uso | ✅ Granular |
| T9: webhook | 1 endpoint (troca do antigo pelo novo) | ⚠️ Coeso: a regressão precisa migrar junto |
| T10: status por token | 1 caso de uso + 1 rota | ✅ Granular |
| T11: remover Stripe | 1 remoção | ✅ Granular |
| T12: remover campos | 1 schema + métodos mortos | ✅ Granular |
| T13: hook/serviço | 1 hook | ✅ Granular |
| T14: página | 1 componente | ✅ Granular |
| T15: .env.example | 1 arquivo | ✅ Granular |

---

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T1 | None | início | ✅ Match |
| T2 | T1 | T1 → T2 | ✅ Match |
| T3 | T2 | T2 → T3 | ✅ Match |
| T4 | T3 | T3 → T4 | ✅ Match |
| T5 | T4 | T4 → T5 | ✅ Match |
| T6 | T5 | T5 → T6 | ✅ Match |
| T7 | T6 | T6 → T7 | ✅ Match |
| T8 | T7 | T7 → T8 | ✅ Match |
| T9 | T8 | T8 → T9 | ✅ Match |
| T10 | T9 | T9 → T10 | ✅ Match |
| T11 | T10 | T10 → T11 | ✅ Match |
| T12 | T11 | T11 → T12 | ✅ Match |
| T13 | T12 | T12 → T13 | ✅ Match |
| T14 | T13 | T13 → T14 | ✅ Match |
| T15 | T14 | T14 → T15 | ✅ Match |

---

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| ---- | --------------------------- | --------------- | --------- | ------ |
| T1 | Domínio | unit | unit | ✅ OK |
| T2 | Adaptador Asaas + portas | unit | unit | ✅ OK |
| T3 | Adaptador Asaas + portas | unit | unit | ✅ OK |
| T4 | Adaptador Asaas + portas | unit | unit | ✅ OK |
| T5 | Adaptador Asaas | unit | unit | ✅ OK |
| T6 | Adaptador Strapi + schema | integration | integration | ✅ OK |
| T7 | Aplicação + composição + controller | integration (mais alto) | integration | ✅ OK |
| T8 | Aplicação | unit | unit | ✅ OK |
| T9 | Controller/rota | integration | integration | ✅ OK |
| T10 | Aplicação + rota | integration (mais alto) | integration | ✅ OK |
| T11 | Portas + remoção de adaptador | unit (teste de ausência) | unit | ✅ OK |
| T12 | Schema + adaptador Strapi | integration | integration | ✅ OK |
| T13 | Frontend hook/serviço | unit | unit | ✅ OK |
| T14 | Frontend componente | unit | unit | ✅ OK |
| T15 | Docs/config | none | none | ✅ OK |

---

## Fora das tarefas (UAT manual, depois do Verifier)

A página do Asaas tem reCAPTCHA, então o teste manual é seu:
1. Subir um túnel https (cloudflared) para o frontend e o backend.
2. Ajustar `STORE_PUBLIC_URL`.
3. Cadastrar o webhook no painel do sandbox com o token.
4. Comprar com Pix (pagar pela simulação do sandbox).
5. Comprar no cartão em 6x com o cartão de teste aprovado.
6. Deixar um Pix expirar.
7. Conferir pedido, estoque e página de sucesso em cada caso.
