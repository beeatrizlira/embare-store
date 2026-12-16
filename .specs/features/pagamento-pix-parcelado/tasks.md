# Pagamento com Pix e cartão parcelado — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/pagamento-pix-parcelado/design.md`
**Status**: Draft
**Branch**: `feat/pagamento-pix-parcelado` (local; push só com autorização)

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: none - strong defaults applied. O repositório não tem testes; framework e comandos foram decididos no design (AD-005).

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Backend domínio (`modules/*/domain`) | unit | Todos os ramos; 1:1 com os ACs; todos os edge cases listados | `backend/src/modules/**/domain/*.test.ts` | `npm --prefix backend run test:unit` |
| Backend aplicação (`modules/*/application`) | unit | Todos os ramos com fakes em memória; 1:1 com os ACs | `backend/src/modules/**/application/*.test.ts` | `npm --prefix backend run test:unit` |
| Backend portas (`ports.ts`) | none | - (typecheck) | - | `npm --prefix backend run typecheck` |
| Backend adaptador Stripe | unit | Parâmetros da sessão por método; tradução de cada evento; assinatura inválida | `backend/src/modules/**/infrastructure/stripe/*.test.ts` | `npm --prefix backend run test:unit` |
| Backend adaptadores Strapi | integration | Caminhos principais de consulta e escrita + erros, em Postgres real | `backend/tests/integration/**/*.int.test.ts` | `npm --prefix backend run test:integration` |
| Backend rotas/controllers | integration | Todas as rotas no escopo: sucesso + edge cases + erros, via HTTP | `backend/tests/integration/**/*.int.test.ts` | `npm --prefix backend run test:integration` |
| Backend schema e config | none | - (build gate) | - | build gate |
| Frontend utils, hooks e serviços | unit | Todos os ramos; 1:1 com os ACs | `frontend/src/**/*.test.ts` | `npm --prefix frontend run test` |
| Frontend componentes | unit (Testing Library) | Cada estado visível e interação dos ACs; papéis acessíveis | `frontend/src/**/*.test.tsx` | `npm --prefix frontend run test` |

## Gate Check Commands

> Generated from codebase - confirm before Execute. Integração exige `docker compose -f backend/docker-compose.test.yml up -d`.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Tarefas só com testes unitários | `npm --prefix backend run test:unit` ou `npm --prefix frontend run test` |
| Full | Tarefas com testes de integração | `npm --prefix backend run test:unit && npm --prefix backend run test:integration` |
| Build | Fim de fase, config ou schema | `npm --prefix backend run typecheck && npm --prefix backend run test:unit && npm --prefix backend run test:integration && npm --prefix frontend run lint && npm --prefix frontend run typecheck && npm --prefix frontend run test` |

---

## Execution Plan

Fases em sequência; tarefas em ordem dentro de cada fase.

### Phase 1: Base de testes do backend

```
T1 → T2 → T3
```

### Phase 2: Domínio

```
T3 → T4 → T5 → T6
T4 → T7
```

### Phase 3: Aplicação

```
T7 → T8 → T9
T8 → T10
T8 → T11
```

### Phase 4: Infraestrutura

```
T11 → T12 → T13 → T14 → T15 → T16
```

### Phase 5: Interface Strapi

```
T16 → T17 → T18 → T19
```

### Phase 6: Base de testes e cliente do frontend

```
T19 → T20 → T21
T20 → T22
```

### Phase 7: Telas do frontend

```
T22 → T23
T21 → T24 → T25
```

---

## Task Breakdown

### T1: Configurar Vitest e typecheck estrito no backend

**What**: Instalar Vitest, criar a config de unitários, o `tsconfig.modules.json` estrito e os scripts `test:unit` e `typecheck`; excluir `tests/` e `vitest*.ts` da compilação do Strapi.
**Where**: `backend/vitest.config.ts`
**Depends on**: None
**Reuses**: `backend/tsconfig.json`
**Requirement**: Fundação (AD-005, AD-006)

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `npm --prefix backend run test:unit` roda e sai com 0 (sem testes ainda)
- [x] `npm --prefix backend run typecheck` checa `src/modules/**` com `strict: true` e o resto com a config atual
- [x] `tsconfig.json` exclui `tests/` e `vitest*.ts`
- [x] `strapi build` não gera arquivos de teste em `dist/`

**Tests**: none
**Gate**: build
**Status**: ✅ Done

**Commit**: `chore(backend): configura vitest e typecheck estrito para modules`

---

### T2: Criar o harness de integração com Postgres e Strapi

**What**: `docker-compose.test.yml` com Postgres 16, config `vitest.integration.config.ts` com globalSetup que limpa `dist`, compila e sobe o Strapi uma vez, e helpers de seed (produto, variante, cupom) e de webhook assinado; script `test:integration`.
**Where**: `backend/tests/integration/setup/global-setup.ts`
**Depends on**: T1
**Reuses**: Roteiro de verificação desta sessão (boot programático, assinatura com `stripe.webhooks.generateTestHeaderString`)
**Requirement**: Fundação (AD-005)

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste de fumaça: Strapi sobe e `GET /api/pedidos` responde 404
- [x] Banco é recriado a cada execução; nenhum dado de teste vaza entre arquivos
- [x] Gate check passes: `npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: 1 teste de integração passa

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `test(backend): adiciona harness de integração com postgres`

---

### T3: Escrever a suíte de regressão do pagamento atual

**What**: Testes de integração que fixam o comportamento de hoje: webhook duplicado aplicado uma vez, falta de estoque, cupom acima do limite, reembolsos, falha/expiração sem rebaixar pedido pago, sessão não paga, assinatura inválida, validações do checkout. Devem passar no código atual, antes de qualquer migração.
**Where**: `backend/tests/integration/payment-regression.int.test.ts`
**Depends on**: T2
**Reuses**: As 23 checagens do roteiro de verificação
**Requirement**: PAY-31, PAY-32, PAY-33, PAY-34, PAY-35, PAY-36, PAY-37

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Um teste por AC de PAY-31 a PAY-37, mais validações existentes do checkout (sem frete, endereço incompleto, quantidade 50, preço falso ignorado)
- [x] Todos passam no código atual, sem mudar código de produção
- [x] Gate check passes: `npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: ≥ 15 testes de integração passam

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `test(backend): fixa comportamento atual do pagamento com testes de regressão`

---

### T4: Criar o value object Money

**What**: `Money` em centavos com `fromCents`, `fromReais`, `plus`, `minus` (satura em zero), `percent` (meio para cima), `allocate` (rateio exato) e `toReais`.
**Where**: `backend/src/modules/checkout/domain/money.ts`
**Depends on**: T3
**Reuses**: Lógica de `distributeDiscountByLine` e `toCents` em `backend/src/api/pedido/services/pedido.ts`
**Requirement**: PAY-05

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes escritos antes: valores não inteiros e negativos rejeitados; 5% de R$ 180,00 = R$ 9,00; 5% de R$ 0,10 = R$ 0,01 (meio para cima); rateio de R$ 10,00 em [1, 1, 1] soma exatamente R$ 10,00
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 10 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): adiciona value object Money em centavos`

---

### T5: Criar PaymentMethod e erros do domínio

**What**: Tipo `PaymentMethod`, `parsePaymentMethod` e a hierarquia `CheckoutError` com mensagens públicas.
**Where**: `backend/src/modules/checkout/domain/payment-method.ts`
**Depends on**: T4
**Reuses**: Mensagens atuais do checkout
**Requirement**: PAY-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes: "pix" e "card" aceitos; ausente, "boleto", "PIX " e número lançam `InvalidPaymentMethodError` com "Escolha a forma de pagamento."
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 5 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): adiciona forma de pagamento e erros de domínio`

---

### T6: Criar o cálculo de totais do pedido

**What**: `calculateOrderTotals` e `discountedLines` com a regra de 5% no Pix.
**Where**: `backend/src/modules/checkout/domain/pricing.ts`
**Depends on**: T5
**Reuses**: `Money` (T4)
**Requirement**: PAY-05, PAY-16, PAY-29, PAY-30

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes: Pix com R$ 200 + cupom R$ 20 + frete R$ 15 → desconto Pix R$ 9,00 e total R$ 186,00; cartão no mesmo carrinho → total R$ 195,00; cupom que zera produtos → desconto Pix 0; total ≤ 0 → `NonPositiveTotalError`; cupom maior que subtotal limitado ao subtotal; soma de `discountedLines` + frete = total
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 8 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): calcula totais com desconto pix`

---

### T7: Criar a tabela de transições de pagamento

**What**: `transitionFor(event)` com estados de origem e resultado para `paid`, `failed`, `expired`, `refunded`, `partially_refunded` e `pending`.
**Where**: `backend/src/modules/checkout/domain/payment-transitions.ts`
**Depends on**: T4
**Reuses**: `PAYABLE_STATUSES` e `PAID_STATUSES` de `backend/src/api/pedido/services/pedido.ts`
**Requirement**: PAY-10, PAY-13, PAY-14, PAY-36

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes: cada linha da tabela do design; `pending` não muda nada; `failed` e `expired` não aceitam origem `paid`
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 7 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): define transições válidas do pagamento`

---

### T8: Definir portas e fakes em memória

**What**: Interfaces de `ports.ts` (design) e fakes em memória para os testes dos casos de uso.
**Where**: `backend/src/modules/checkout/application/ports.ts`
**Depends on**: T7
**Reuses**: Tipos do domínio (T4 a T7)
**Requirement**: Fundação (AD-002, AD-004)

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Todas as portas do design declaradas; fakes em `application/testing/fakes.ts`, fora do build do Strapi
- [x] Gate check passes: `npm --prefix backend run typecheck`

**Tests**: none
**Gate**: build
**Status**: ✅ Done

**Commit**: `feat(checkout): declara portas da aplicação e fakes de teste`

---

### T9: Implementar o caso de uso CreateCheckout

**What**: Orquestra método, catálogo, cupom, frete, totais, criação do pedido, sessão e vínculo; cancela o pedido se o gateway falhar. Move a validação do recebedor para `application/recipient.ts`.
**Where**: `backend/src/modules/checkout/application/create-checkout.ts`
**Depends on**: T8
**Reuses**: `normalizeCartItems`; regras de `normalizeRecipient`
**Requirement**: PAY-04, PAY-05, PAY-06, PAY-08, PAY-09, PAY-15, PAY-16, PAY-27, PAY-30

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes com fakes: rascunho salvo com `paymentMethod` e `pixDiscount`; gateway recebe método e linhas com desconto; campos de preço/total na entrada não alteram nada; gateway falhando → pedido cancelado, log com id, `PaymentUnavailableError`; método inválido → nenhum pedido criado
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 10 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): cria caso de uso de checkout com forma de pagamento`

---

### T10: Implementar o caso de uso HandlePaymentEvent

**What**: Aplica cada `PaymentEvent` com as regras atuais de estoque, cupom, revisão, reembolso e etiqueta.
**Where**: `backend/src/modules/checkout/application/handle-payment-event.ts`
**Depends on**: T8
**Reuses**: Lógica de `confirmPaymentFromStripe` e `markRefundedFromStripe`
**Requirement**: PAY-10, PAY-11, PAY-12, PAY-13, PAY-14, PAY-31, PAY-32, PAY-33, PAY-34, PAY-35, PAY-36, PAY-37

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes com fakes: um por AC listado; `pending` não toca estoque; segundo `paid` não baixa estoque; falta de estoque → pago + revisão + sem etiqueta
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 12 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): cria caso de uso de eventos de pagamento`

---

### T11: Implementar o caso de uso GetCheckoutStatus

**What**: Valida o formato do `session_id`, busca o pedido e devolve só a visão pública.
**Where**: `backend/src/modules/checkout/application/get-checkout-status.ts`
**Depends on**: T8
**Reuses**: Nenhum
**Requirement**: PAY-23, PAY-25

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes: formato inválido, vazio e inexistente → `CheckoutNotFoundError`; resposta tem exatamente as 5 chaves do AC, sem e-mail, nome, endereço ou CPF
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 5 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): cria consulta pública de status do checkout`

---

### T12: Implementar o StripePaymentGateway

**What**: Monta a sessão por método, verifica a assinatura e traduz eventos do Stripe em `PaymentEvent`.
**Where**: `backend/src/modules/checkout/infrastructure/stripe/stripe-payment-gateway.ts`
**Depends on**: T11
**Reuses**: `extractStripeRefs`, `ensureStripeSessionIdInSuccessUrl` de `backend/src/api/pedido/services/pedido.ts`
**Requirement**: PAY-06, PAY-07, PAY-15

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes com cliente Stripe falso: Pix → `['pix']`, `expires_after_seconds: 1800`, `expires_at` = agora + 1860; cartão → `['card']`, `installments.enabled: true`, sem `expires_at`; `completed` pago → `paid`; `completed` não pago → `pending`; `async_payment_succeeded` → `paid`; `async_payment_failed` → `failed`; `expired` → `expired`; `charge.refunded` total e parcial; evento desconhecido → `ignored`; assinatura inválida lança
- [x] Gate check passes: `npm --prefix backend run test:unit`
- [x] Test count: ≥ 12 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(checkout): adiciona gateway stripe com pix e parcelamento`

---

### T13: Adicionar paymentMethod e pixDiscount ao pedido

**What**: Novos campos no schema do pedido e tipos gerados.
**Where**: `backend/src/api/pedido/content-types/pedido/schema.json`
**Depends on**: T12
**Reuses**: Schema atual
**Requirement**: PAY-08

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `paymentMethod` (enum pix/card, opcional) e `pixDiscount` (decimal, padrão 0) no schema
- [x] Suíte de regressão (T3) continua verde
- [x] Gate check passes: build

**Tests**: none
**Gate**: build
**Status**: ✅ Done

**Commit**: `feat(pedido): adiciona forma de pagamento e desconto pix ao pedido`

---

### T14: Implementar o repositório de pedidos e o TransactionRunner Strapi

**What**: `StrapiOrderRepository` (criar, vincular sessão, cancelar, buscar por refs e por sessão, `applyTransition` com guarda da tabela, revisão) e `StrapiTransactionRunner`.
**Where**: `backend/src/modules/checkout/infrastructure/strapi/order-repository.ts`
**Depends on**: T13
**Reuses**: `generateUniqueOrderNumber`, `getOrCreateClienteByUserId`, `findOrderByStripeReferences`
**Requirement**: PAY-08, PAY-31, PAY-36

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes de integração: cria com Money convertido para reais; `applyTransition(paid)` duas vezes → segunda retorna falso; `failed` em pedido pago → falso; rollback da transação desfaz a transição
- [x] Gate check passes: `npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: ≥ 6 testes de integração novos passam

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(checkout): adiciona repositório de pedidos e transações strapi`

---

### T15: Implementar os adaptadores de catálogo, cupom e frete

**What**: `StrapiCatalog`, `StrapiCouponValidator` e `StrapiShippingQuoter`, todos de leitura e envolvendo código existente.
**Where**: `backend/src/modules/checkout/infrastructure/strapi/catalog.ts`
**Depends on**: T14
**Reuses**: `buildPricedOrderItems`, `validateForSubtotal`, `findOption`
**Requirement**: PAY-09

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes de integração: preço vem do banco (variante e produto); estoque insuficiente rejeitado; cupom inválido rejeitado com a mensagem atual; frete delegado ao service de frete (stub do Melhor Envio)
- [x] Gate check passes: `npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: ≥ 5 testes de integração novos passam

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(checkout): adiciona adaptadores de catálogo, cupom e frete`

---

### T16: Implementar os adaptadores de estoque, uso de cupom e etiqueta

**What**: `StrapiInventory`, `StrapiCouponUsage` e `StrapiLabelScheduler`, envolvendo `inventory.ts` e `createLabelForOrder`.
**Where**: `backend/src/modules/checkout/infrastructure/strapi/inventory.ts`
**Depends on**: T15
**Reuses**: `applyOrderStock`, `registerCouponUsage`, `releaseCouponUsage`, `scheduleShippingLabel`
**Requirement**: PAY-32, PAY-33, PAY-34, PAY-37

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes de integração: baixa e devolução de estoque nas versões rascunho e publicada; falta de estoque lança `StockShortageError`; cupom no limite retorna falso
- [x] Gate check passes: `npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: ≥ 4 testes de integração novos passam

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(checkout): adiciona adaptadores de estoque, cupom e etiqueta`

---

### T17: Ligar POST /checkout/session ao CreateCheckout

**What**: `container.ts` com `buildCheckoutModule(strapi)`; controller `createCheckoutSession` passa a chamar o caso de uso e mapear erros; remove o método antigo do service.
**Where**: `backend/src/modules/checkout/infrastructure/container.ts`
**Depends on**: T16
**Reuses**: `resolveOptionalUser`, rate limit existente
**Requirement**: PAY-04, PAY-06, PAY-07, PAY-09, PAY-15, PAY-27, PAY-30

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes de integração via HTTP (Stripe falso injetado no container): `paymentMethod: "boleto"` → 400; Pix cria sessão só com Pix; cartão cria sessão com parcelamento; Stripe falhando → 500 e pedido cancelado; total zero → 400
- [x] Suíte de regressão (T3) verde
- [x] Gate check passes: `npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: ≥ 5 testes de integração novos passam, regressão inalterada

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `refactor(pedido): checkout passa a usar o módulo checkout`

---

### T18: Ligar o webhook do Stripe ao HandlePaymentEvent

**What**: Controller `stripeWebhook` usa o gateway para verificar e traduzir e o caso de uso para aplicar; remove `processStripeEvent` e métodos `mark*` do service e o `getStripeClient` duplicado do controller.
**Where**: `backend/src/api/pedido/controllers/pedido.ts`
**Depends on**: T17
**Reuses**: `getWebhookRawBody`
**Requirement**: PAY-10, PAY-11, PAY-12, PAY-13, PAY-14

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes de integração dos eventos Pix: `completed` não pago mantém pendente e estoque; `async_payment_succeeded` confirma com estoque e cupom; `async_payment_failed` → `payment_failed`; `expired` → `canceled`
- [x] Suíte de regressão (T3) verde
- [x] Gate check passes: `npm --prefix backend run test:unit && npm --prefix backend run test:integration`
- [x] Test count: ≥ 4 testes de integração novos passam, regressão inalterada

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `refactor(pedido): webhook do stripe passa a usar o módulo checkout`

---

### T19: Criar a rota GET /checkout/status/:sessionId

**What**: Rota pública com rate limit 60/min e controller que chama `GetCheckoutStatus`.
**Where**: `backend/src/api/pedido/routes/custom-pedido.ts`
**Depends on**: T18
**Reuses**: `global::rate-limit`
**Requirement**: PAY-23, PAY-25, PAY-28

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes de integração: sessão existente → 200 com as 5 chaves; formato inválido → 404; inexistente → 404; 61ª requisição no minuto → 429
- [x] Gate check passes: build
- [x] Test count: ≥ 4 testes de integração novos passam

**Tests**: integration
**Gate**: build
**Status**: ✅ Done

**Commit**: `feat(pedido): adiciona consulta pública de status do checkout`

---

### T20: Configurar Vitest e Testing Library no frontend

**What**: Vitest com jsdom, Testing Library, alias `@/`, scripts `test` e `typecheck`.
**Where**: `frontend/vitest.config.ts`
**Depends on**: T19
**Reuses**: `frontend/tsconfig.json`
**Requirement**: Fundação (AD-005)

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `npm --prefix frontend run test` e `typecheck` saem com 0
- [x] `next build` ignora arquivos de teste

**Tests**: none
**Gate**: build
**Status**: ✅ Done

**Nota**: `next build` compila e passa no typecheck com os testes; o prerender falha por um problema pré-existente: `useSearchParams` sem `Suspense` em `components/Search` (Header), acusado em `/checkout/sucesso`.

**Commit**: `chore(frontend): configura vitest e testing library`

---

### T21: Atualizar o cliente da API de checkout

**What**: `createCheckoutSession` envia `paymentMethod`; novo `getCheckoutStatus(sessionId)` que distingue 404 de outros erros.
**Where**: `frontend/src/services/Strapi/Checkout.ts`
**Depends on**: T20
**Reuses**: `parseCheckoutError`
**Requirement**: PAY-17, PAY-24

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes com `fetch` falso: corpo enviado contém `paymentMethod` e nenhum campo de total; status 200 → dados; 404 → resultado `not_found`; 500 → erro
- [x] Gate check passes: `npm --prefix frontend run test`
- [x] Test count: ≥ 4 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(frontend): envia forma de pagamento e consulta status do checkout`

---

### T22: Criar a prévia de preço e o seletor de pagamento

**What**: `pixPreview(subtotal, shipping)` e o componente `PaymentMethodSelector` com rádios nativos em `fieldset`, mostrando o total de cada forma.
**Where**: `frontend/src/components/PaymentMethodSelector/index.tsx`
**Depends on**: T20
**Reuses**: `toCurrency` de `CheckoutFlow`
**Requirement**: PAY-01, PAY-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes: prévia de R$ 180 + frete R$ 15 → desconto R$ 9,00 e total R$ 186,00; componente mostra "Pix" e "Cartão de crédito" com seus totais; selecionar Pix mostra o desconto; rádios acessíveis por papel e nome
- [x] Gate check passes: `npm --prefix frontend run test`
- [x] Test count: ≥ 5 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(frontend): adiciona seletor de forma de pagamento`

---

### T23: Integrar o seletor ao fluxo de checkout

**What**: `CheckoutFlow` mostra o seletor depois do frete, desabilita "Ir para pagamento" sem método e troca o texto técnico sobre o Stripe; `CartPage` repassa o método.
**Where**: `frontend/src/components/CheckoutFlow/index.tsx`
**Depends on**: T22
**Reuses**: `PaymentMethodSelector` (T22), `createCheckoutSession` (T21)
**Requirement**: PAY-01, PAY-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes: botão desabilitado sem método e habilitado ao escolher; `onCheckout` recebe o método escolhido; textos "Stripe Hosted Checkout" e "redirecionamento ao Stripe" não aparecem
- [x] Gate check passes: `npm --prefix frontend run test`
- [x] Test count: ≥ 3 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(frontend): adiciona escolha de pagamento ao checkout`

---

### T24: Criar o estado da página de sucesso e o polling

**What**: Função pura `deriveSuccessView` e hook `useCheckoutStatus` (3 s, até 60 s, para no estado final).
**Where**: `frontend/src/hooks/useCheckoutStatus.ts`
**Depends on**: T21
**Reuses**: `getCheckoutStatus` (T21)
**Requirement**: PAY-18, PAY-19, PAY-21, PAY-22, PAY-24

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes com timers falsos: pendente → consulta a cada 3 s; pago → para e retorna `confirmed`; `failed`/`canceled`/`refunded` → `not_completed`; 60 s pendente → `timeout`; 404 → `not_found`; erro de rede conta como tentativa
- [x] Gate check passes: `npm --prefix frontend run test`
- [x] Test count: ≥ 7 testes unitários passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(frontend): consulta status do pedido após o pagamento`

---

### T25: Reescrever a página de sucesso

**What**: `CheckoutSuccessPage` lê `session_id` dentro de `Suspense`, mostra cada estado com textos da spec numa região `role="status"`, e limpa o carrinho só quando confirmado.
**Where**: `frontend/src/components/CheckoutSuccessPage/index.tsx`
**Depends on**: T24
**Reuses**: `useCheckoutStatus` (T24), store do carrinho
**Requirement**: PAY-17, PAY-19, PAY-20, PAY-21, PAY-22, PAY-24, PAY-26

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes: cada estado mostra o texto exato da spec e o número do pedido quando houver; carrinho limpo só em `confirmed`; `not_completed` tem link para o carrinho; textos dentro de `role="status"`; sem `session_id` → "Não encontramos este pedido."
- [x] Gate check passes: build
- [x] Test count: ≥ 6 testes unitários passam

**Tests**: unit
**Gate**: build
**Status**: ✅ Done

**Commit**: `feat(frontend): página de sucesso mostra o status real do pedido`

---

## Validação manual (UAT) depois do Verifier

Precisa das chaves de teste do Stripe (a usuária configura no `.env`):

1. Compra Pix em modo de teste: pedido pendente, depois pago; estoque baixa uma vez; página muda para "Pedido confirmado".
2. Compra no cartão de teste com parcelamento: conferir quantas parcelas o Stripe oferece e se estão sem juros.
3. Deixar um Pix expirar: pedido cancelado, página mostra "Pagamento não concluído".

---

## Phase Execution Map

```
Fase 1:  T1 → T2 → T3
Fase 2:  T3 → T4 → T5 → T6
Fase 2:  T4 → T7
Fase 3:  T7 → T8 → T9
Fase 3:  T8 → T10
Fase 3:  T8 → T11
Fase 4:  T11 → T12 → T13 → T14 → T15 → T16
Fase 5:  T16 → T17 → T18 → T19
Fase 6:  T19 → T20 → T21
Fase 6:  T20 → T22
Fase 7:  T22 → T23
Fase 7:  T21 → T24 → T25
```

Execução estritamente sequencial, na ordem numérica. 25 tarefas → cerca de 4 lotes de ~7.

---

## Task Granularity Check

| Task | Scope | Status |
| ---- | ----- | ------ |
| T1 | Config de testes do backend | ✅ Granular (config coesa) |
| T2 | Harness de integração | ⚠️ Setup + helpers coesos, mesma pasta |
| T3 | Uma suíte de regressão | ✅ Granular |
| T4 | 1 value object | ✅ Granular |
| T5 | 1 tipo + erros | ⚠️ 2 arquivos do domínio, coesos |
| T6 | 1 função de cálculo | ✅ Granular |
| T7 | 1 tabela de transições | ✅ Granular |
| T8 | Portas + fakes | ⚠️ Interfaces e seus fakes, coesos |
| T9 | 1 caso de uso | ✅ Granular |
| T10 | 1 caso de uso | ✅ Granular |
| T11 | 1 caso de uso | ✅ Granular |
| T12 | 1 adaptador | ✅ Granular |
| T13 | 1 schema | ✅ Granular |
| T14 | Repositório + runner de transação | ⚠️ Dois adaptadores de persistência, coesos |
| T15 | 3 adaptadores de leitura finos | ⚠️ Wrappers de poucas linhas, mesma responsabilidade |
| T16 | 3 adaptadores de escrita finos | ⚠️ Wrappers de poucas linhas, mesma responsabilidade |
| T17 | 1 endpoint + composição | ✅ Granular |
| T18 | 1 endpoint | ✅ Granular |
| T19 | 1 endpoint | ✅ Granular |
| T20 | Config de testes do frontend | ✅ Granular |
| T21 | 1 serviço | ✅ Granular |
| T22 | 1 componente + 1 função de prévia | ⚠️ Função usada só pelo componente |
| T23 | 1 componente (e 1 prop no carrinho) | ✅ Granular |
| T24 | 1 hook + função pura | ⚠️ Função usada só pelo hook |
| T25 | 1 componente | ✅ Granular |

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
| T7 | T4 | T4 → T7 | ✅ Match |
| T8 | T7 | T7 → T8 | ✅ Match |
| T9 | T8 | T8 → T9 | ✅ Match |
| T10 | T8 | T8 → T10 | ✅ Match |
| T11 | T8 | T8 → T11 | ✅ Match |
| T12 | T11 | T11 → T12 | ✅ Match |
| T13 | T12 | T12 → T13 | ✅ Match |
| T14 | T13 | T13 → T14 | ✅ Match |
| T15 | T14 | T14 → T15 | ✅ Match |
| T16 | T15 | T15 → T16 | ✅ Match |
| T17 | T16 | T16 → T17 | ✅ Match |
| T18 | T17 | T17 → T18 | ✅ Match |
| T19 | T18 | T18 → T19 | ✅ Match |
| T20 | T19 | T19 → T20 | ✅ Match |
| T21 | T20 | T20 → T21 | ✅ Match |
| T22 | T20 | T20 → T22 | ✅ Match |
| T23 | T22 | T22 → T23 | ✅ Match |
| T24 | T21 | T21 → T24 | ✅ Match |
| T25 | T24 | T24 → T25 | ✅ Match |

---

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| ---- | --------------------------- | --------------- | --------- | ------ |
| T1 | Config | none | none | ✅ OK |
| T2 | Harness de integração | integration | integration | ✅ OK |
| T3 | Testes de rota | integration | integration | ✅ OK |
| T4 | Domínio | unit | unit | ✅ OK |
| T5 | Domínio | unit | unit | ✅ OK |
| T6 | Domínio | unit | unit | ✅ OK |
| T7 | Domínio | unit | unit | ✅ OK |
| T8 | Portas | none | none | ✅ OK |
| T9 | Aplicação | unit | unit | ✅ OK |
| T10 | Aplicação | unit | unit | ✅ OK |
| T11 | Aplicação | unit | unit | ✅ OK |
| T12 | Adaptador Stripe | unit | unit | ✅ OK |
| T13 | Schema | none | none | ✅ OK |
| T14 | Adaptador Strapi | integration | integration | ✅ OK |
| T15 | Adaptador Strapi | integration | integration | ✅ OK |
| T16 | Adaptador Strapi | integration | integration | ✅ OK |
| T17 | Rota + composição | integration | integration | ✅ OK |
| T18 | Rota | integration | integration | ✅ OK |
| T19 | Rota | integration | integration | ✅ OK |
| T20 | Config | none | none | ✅ OK |
| T21 | Serviço frontend | unit | unit | ✅ OK |
| T22 | Componente + util | unit | unit | ✅ OK |
| T23 | Componente | unit | unit | ✅ OK |
| T24 | Hook + util | unit | unit | ✅ OK |
| T25 | Componente | unit | unit | ✅ OK |

## Requirement Coverage

| Requirement | Tasks |
| ----------- | ----- |
| PAY-01, PAY-02 | T22, T23 |
| PAY-03 | T23 |
| PAY-04 | T5, T9, T17 |
| PAY-05 | T4, T6, T9 |
| PAY-06, PAY-07, PAY-15 | T12, T17 |
| PAY-08 | T9, T13, T14 |
| PAY-09 | T9, T15, T17 |
| PAY-10 a PAY-14 | T7, T10, T18 |
| PAY-16 | T6, T9 |
| PAY-17 | T21, T25 |
| PAY-18, PAY-22 | T24, T25 |
| PAY-19, PAY-21, PAY-24 | T24, T25 |
| PAY-20, PAY-26 | T25 |
| PAY-23, PAY-25 | T11, T19 |
| PAY-27 | T9, T17 |
| PAY-28 | T19 |
| PAY-29 | T6 |
| PAY-30 | T6, T9, T17 |
| PAY-31 a PAY-37 | T3, T10, T14, T16 |
