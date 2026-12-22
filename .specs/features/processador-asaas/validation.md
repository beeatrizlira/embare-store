# Troca do processador de pagamento: Stripe → Asaas — Relatório de validação (rodada 3)

## Validation: processador-asaas (rodada 3) - PASS ✅

**Date**: 2026-12-22
**Spec**: `.specs/features/processador-asaas/spec.md`
**Diff range**: feature `b690fb3..59b4830` (branch `feat/processador-asaas`, 18 commits); correção desta rodada `543c74f..59b4830` (só `59b4830`)
**Verifier**: independent sub-agent (author ≠ verifier), rodada 3 de 3

O gap da rodada 2 está fechado. O commit `59b4830` só mexe em `backend/src/modules/checkout/application/create-checkout.test.ts` (`git diff 543c74f..HEAD --stat`: 1 arquivo, +6 −4). O código de produção não mudou. Agora o teste do ASA-34 confere a ausência do telefone. Os dois casos do ASA-32 conferem a ausência de e-mail, CPF e telefone, tanto na mensagem quanto no detalhe logado.

Resultado:
- **ACs**: 43/43, sem spec-precision gap aberto;
- **Gates**: os 6 verdes, com 333 testes;
- **Sensor**: 5 mutantes, todos mortos. Entre eles estão M15 e M11, e também M16, uma variante com o e-mail no detalhe do erro.

---

## Resumo das rodadas anteriores

### Rodada 1 (`b690fb3..0507987`): FAIL ❌
- Foram 41/43 ACs, com 1 gap (ASA-34, conteúdo do log não verificado) e 2 spec-precision gaps (ASA-23 e ASA-37).
- Dos 17 mutantes, 15 morreram. Os sobreviventes M11 e I4 eram o mesmo defeito: o `logger.error` sem o erro do Asaas passava.
- Os gates estavam verdes, com 331 testes.
- **Correções**:
  - `703244e`: teste do ASA-34, detalhe logado no ASA-32 e normalização da barra final de `STORE_PUBLIC_URL`;
  - `543c74f`: texto do ASA-23 no spec, e precedência do checkout e 405 do ASA-37 no design.

### Rodada 2 (`b690fb3..543c74f`): FAIL ❌
- Foram 42/43 ACs, e os spec-precision gaps foram fechados.
- Dos 8 mutantes, 7 morreram: M11, M11b, M11c, M14, M1, M3 e M9. **O M15 sobreviveu**: ele põe `request.customer.phone` na mensagem do `logger.error`, e nenhum teste conferia a ausência do telefone exigida pelo ASA-34.
- Os gates estavam verdes, com 333 testes.
- **Correção**: `59b4830` acrescenta `not.toContain(RECIPIENT.phone)` ao ASA-34 e passa o ASA-32 a conferir e-mail, CPF e telefone na mensagem e no detalhe.

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1–T15 | ✅ Done | Todas `✅ Done` em `tasks.md`. As correções `703244e`, `543c74f` e `59b4830` não são tarefas novas. |

---

## Spec-Anchored Acceptance Criteria

Evidência é `arquivo:linha` + asserção. Os caminhos são relativos a `backend/`, a não ser os que começam com `frontend/`.

Como foi feita a conferência:
- **Arquivo que mudou**: o único é `create-checkout.test.ts`, e as citações dele foram conferidas de novo no HEAD `59b4830`. Só se deslocaram as linhas a partir da 250: o ASA-32 ficou 1 linha maior, o ASA-33 passou para 261-267 e o ASA-34 para 271-282. As linhas 1-249, usadas pelo ASA-03, não mudaram.
- **Chave de API (ASA-34)**: as linhas de `asaas-http.test.ts` foram conferidas de novo. O teste está em `:149` e as asserções em `:167-169`.
- **Demais ACs**: a evidência é a da rodada 2, conferida no HEAD `543c74f`. Nenhum outro arquivo mudou desde então.

### P1: Pagar com Pix

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| ASA-01 | `billingTypes:["PIX"]`, `chargeTypes:["DETACHED"]`, `minutesToExpire:30` | `src/modules/checkout/infrastructure/asaas/asaas-payment-gateway.test.ts:108-111` - `expect(body.billingTypes).toEqual(['PIX'])`, `chargeTypes toEqual(['DETACHED'])`, `minutesToExpire toBe(30)`, `not.toHaveProperty('installment')`; HTTP `tests/integration/checkout-session.int.test.ts:68-71` | ✅ PASS |
| ASA-02 | Valor no Asaas = total do domínio (produtos − cupom − 5% + frete), centavos exatos | `asaas-payment-gateway.test.ts:130` - `expect(sumOfItemsInCents()).toBe(totals.total.cents)`; `checkout-session.int.test.ts:72-73` - `itemCents() toEqual([9500,1500])`, soma `toBe(Math.round(Number(saved.total)*100))` | ✅ PASS |
| ASA-03 | `checkoutUrl` do Asaas; pedido `pending_payment`/`unpaid` | `checkout-session.int.test.ts:118-126` - `toMatchObject({status:'pending_payment', paymentStatus:'unpaid', …})`, `checkoutUrl toBe(…)`; unit `src/modules/checkout/application/create-checkout.test.ts:116-117` | ✅ PASS |
| ASA-04 | `CHECKOUT_PAID` Pix confirmado → `paid`/`paid` | `tests/integration/asaas-webhook.int.test.ts:66-74` - `toMatchObject({status:'paid', paymentStatus:'paid', stockApplied:true, needsReview:false})`; unit `src/modules/checkout/application/handle-payment-notice.test.ts:171-176` | ✅ PASS |
| ASA-05 | `CHECKOUT_EXPIRED` → `canceled`/`unpaid` | `asaas-webhook.int.test.ts:123-129` (each) - `toMatchObject({status:'canceled', paymentStatus:'unpaid'})`; unit `handle-payment-notice.test.ts:258-259` | ✅ PASS |
| ASA-06 | `CHECKOUT_CANCELED` → `canceled`/`unpaid` | `asaas-webhook.int.test.ts:123-129` (each `CHECKOUT_CANCELED`) | ✅ PASS |

### P1: Cartão em até 6x

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| ASA-07 | `CREDIT_CARD`, `["DETACHED","INSTALLMENT"]`, `maxInstallmentCount:6`, `1440` | `asaas-payment-gateway.test.ts:118-121` - `toEqual(['CREDIT_CARD'])`, `toEqual(['DETACHED','INSTALLMENT'])`, `installment toEqual({maxInstallmentCount:6})`, `toBe(1440)`; HTTP `checkout-session.int.test.ts:99-102` | ✅ PASS |
| ASA-08 | Total sem desconto Pix, centavos exatos | `asaas-payment-gateway.test.ts:138,142` - `pixDiscount.cents toBe(0)`, `sumOfItemsInCents() toBe(totals.total.cents)`; HTTP `checkout-session.int.test.ts:103` - `itemCents() toEqual([10000,1500])` | ✅ PASS |
| ASA-09 | Cartão à vista ou parcelado confirmado → `paid`/`paid` | `asaas-webhook.int.test.ts:83-91` - 6 cobranças `CONFIRMED` → `toMatchObject({status:'paid', paymentStatus:'paid', needsReview:false})`; `asaas-payment-gateway.test.ts:326` - `{captured:17_014, refunded:0}` | ✅ PASS |
| ASA-10 | Texto "em até 6x sem juros" | `frontend/src/components/PaymentMethodSelector/index.test.tsx:25` - `getByText('em até 6x sem juros')` | ✅ PASS |

### P1: Webhook seguro e idempotente

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| ASA-11 | Sem header/token diferente → 401, nada alterado | `asaas-webhook.int.test.ts:51-55` - `status toBe(401)`, `'Token do webhook inválido.'`, `paymentQueries toEqual([])`, pedido inalterado, estoque `[3,3]`; unit `asaas-payment-gateway.test.ts:220-227` | ✅ PASS |
| ASA-12 | Tempo constante | `asaas-payment-gateway.test.ts:236-239` - `timingSafeEqual` 1x sobre `sha256` dos dois valores | ✅ PASS |
| ASA-13 | Consulta `GET /v3/payments?checkoutSession=<id>` e decide pelo resultado | `asaas-payment-gateway.test.ts:307-309` - URL `…/v3/payments?checkoutSession=chk_123&limit=100`, `GET`, timeout 5000; `handle-payment-notice.test.ts:112-116`; HTTP `asaas-webhook.int.test.ts:68` - `paymentQueries toEqual([checkoutId])` | ✅ PASS |
| ASA-14 | Cobranças não confirmam → 200, pedido inalterado | `asaas-webhook.int.test.ts:102-105` - `200`, `updated false`, `pending_payment/unpaid`, estoque `[3,3]`; unit `handle-payment-notice.test.ts:89-92` | ✅ PASS |
| ASA-15 | Estoque e cupom aplicados uma vez | `tests/integration/payment-regression.int.test.ts:93-98` - 1 só `updated:true`, estoque `[1,1]`, cupom `1`; unit `handle-payment-notice.test.ts:188-191`, `306-308` | ✅ PASS |
| ASA-16 | Evento fora da lista ou sem pedido → 200 sem alteração | `asaas-webhook.int.test.ts:155-157` - `{received:true, handled:false, updated:false}`; `:163-165` - `{received:true, handled:true, updated:false}`, `paymentQueries []` | ✅ PASS |
| ASA-17 | Falha da consulta → 500, pedido inalterado | `asaas-webhook.int.test.ts:117-118` - `status toBe(500)`, pedido inalterado; unit `handle-payment-notice.test.ts:99-103`; `asaas-payment-gateway.test.ts:382-398` (hasMore, 400/401/503, lista ausente) | ✅ PASS |
| ASA-18 | Valor pago ≠ total → pago + `needsReview` + nota exata | `asaas-webhook.int.test.ts:177-178` - `needsReview:true`, `notes toContain('Valor pago diferente do total do pedido.')`; unit `handle-payment-notice.test.ts:200-204` - `notes toEqual([…])`, sem etiqueta | ✅ PASS |

### P1: Página de sucesso com o status real

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| ASA-19 | Token ≥ 128 bits, base64url | `tests/integration/order-repository.int.test.ts:220-223` - `toMatch(PUBLIC_TOKEN_FORMAT)` (`/^[A-Za-z0-9_-]{22}$/`), tokens diferentes, persistido; fonte `randomBytes(16).toString('base64url')` | ✅ PASS |
| ASA-20 | `successUrl`/`expiredUrl` → `/checkout/sucesso?pedido=<token>`; `cancelUrl` → `/carrinho` | `checkout-session.int.test.ts:137-142` - `callback toEqual({…})`; unit `asaas-payment-gateway.test.ts:149-154`. **Novo**: `asaas-payment-gateway.test.ts:157-176` - com `STORE_PUBLIC_URL` terminada em `/`, `callback toEqual({successUrl:'${STORE_URL}/checkout/sucesso?pedido=${TOKEN}', expiredUrl: idem, cancelUrl:'${STORE_URL}/carrinho'})` (mutante M14 morto) | ✅ PASS |
| ASA-21 | Página consulta `GET /api/checkout/status/<token>` e mostra os estados | `frontend/src/components/CheckoutSuccessPage/index.test.tsx:48,55,61` - `getStatus toHaveBeenCalledWith(TOKEN)`, "Estamos confirmando seu pagamento" → "Pedido confirmado"; `frontend/src/services/Strapi/Checkout.test.ts:63`; backend `tests/integration/checkout-status.int.test.ts:33-40` | ✅ PASS |
| ASA-22 | Token desconhecido → 404 e "pedido não encontrado" | `checkout-status.int.test.ts:53-54` - `404`, `'Não encontramos este pedido.'`; `frontend/src/components/CheckoutSuccessPage/index.test.tsx:115,123,132`; `frontend/src/services/Strapi/Checkout.test.ts:78` | ✅ PASS |
| ASA-23 | **Texto novo**: só número, status, status de pagamento, forma de pagamento e total, sem dado pessoal | `src/modules/checkout/application/get-checkout-status.test.ts:31-37` - `toStrictEqual({orderNumber, status:'paid', paymentStatus:'paid', paymentMethod:'pix', total:186})`, com o pedido de entrada trazendo `items` e `publicToken`, que não saem; HTTP `checkout-status.int.test.ts:34-40` - `response.body.data toEqual({orderNumber, status:'pending_payment', paymentStatus:'unpaid', paymentMethod:'pix', total:110})`; o controller responde só `{ data }` (`src/api/pedido/controllers/pedido.ts:96`). O conjunto exato agora coincide com o spec; o spec-precision gap da rodada 1 foi fechado | ✅ PASS |
| ASA-24 | 60 req/min por IP | `tests/integration/checkout-status-rate-limit.int.test.ts:36-38` - 60 primeiras `200`, `statuses[60] toBe(429)`, outro token do mesmo IP `429`; config `src/api/pedido/routes/custom-pedido.ts:19` (`max: 60, windowMs: 60_000`) | ✅ PASS |

### P1: Garantias do pagamento

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| ASA-25 | Estoque baixado 1x, cupom 1x | `asaas-webhook.int.test.ts:75-76` - estoque `[2,2]`, `couponUsage toBe(1)`; `payment-regression.int.test.ts:95-96`; unit `handle-payment-notice.test.ts:177-178` | ✅ PASS |
| ASA-26 | Falta de estoque → pago, `stockApplied:false`, `needsReview:true` | `payment-regression.int.test.ts:107-108`; unit `handle-payment-notice.test.ts:216` | ✅ PASS |
| ASA-27 | Estorno total → `refunded`, estoque volta, cupom liberado | `payment-regression.int.test.ts:135-137` - estoque `[3,3]`, cupom `0`, `refunded/refunded`; `:146-147`; unit `handle-payment-notice.test.ts:282-284`; domínio `src/modules/checkout/domain/payment-reconciliation.test.ts:16` | ✅ PASS |
| ASA-28 | Estorno parcial → `partially_refunded`, estoque baixado | `payment-regression.int.test.ts:159-160`; unit `handle-payment-notice.test.ts:318-319`; `asaas-payment-gateway.test.ts:379` - só `refunds[]` `DONE` contam | ✅ PASS |
| ASA-29 | Expiração/cancelamento de pedido pago → continua pago | `payment-regression.int.test.ts:165-176` - `toMatchObject({status:'paid', paymentStatus:'paid'})`; unit `handle-payment-notice.test.ts:268-270` | ✅ PASS |
| ASA-30 | Pix pago após expiração → pago pelas regras de ASA-25/26 | `asaas-webhook.int.test.ts:137-144` - `canceled` → `paid/paid`, `stockApplied:true`, estoque `[2,2]`; unit `handle-payment-notice.test.ts:246-248` | ✅ PASS |
| ASA-31 | Pago sem revisão → agenda etiqueta | `payment-regression.int.test.ts:194-195`, `:211-213` (com revisão não agenda); unit `handle-payment-notice.test.ts:179` | ✅ PASS |

### P2: Falhas do Asaas ao criar o pagamento

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| ASA-32 | 10 s ou 5xx → cancela, 502 com a mensagem exata | `checkout-session.int.test.ts:154-157` - `502`, mensagem exata, pedido `canceled`; `asaas-payment-gateway.test.ts:106` - `AbortSignal.timeout(10_000)`; `src/modules/checkout/infrastructure/asaas/asaas-http.test.ts:105-121` - timeout → `PaymentProviderUnavailableError` com `'tempo esgotado'`; unit `create-checkout.test.ts:243-253` (it.each 503 e erro inesperado) - `publicMessage toBe('Não foi possível iniciar o pagamento. Tente novamente.')`, `status toBe('canceled')`, `loggedDetail() toContain('[503]')`; **novo em 59b4830**: `:250-252` - para `RECIPIENT.email`, `RECIPIENT.cpf` e `RECIPIENT.phone`, `expect(`${message} ${loggedDetail()}`).not.toContain(personal)` | ✅ PASS |
| ASA-33 | Asaas 400 → cancela, 400 com a mensagem exata | `checkout-session.int.test.ts:168-170`; unit `create-checkout.test.ts:261-267` - `toBeInstanceOf(InvalidCheckoutInputError)`, `publicMessage toBe('Confira nome, CPF, celular e endereço e tente novamente.')`, `status toBe('canceled')` (linhas deslocadas +1 pelo commit 59b4830) | ✅ PASS |
| ASA-34 | Log **com** status HTTP e código do Asaas, **sem** chave de API, CPF, e-mail ou telefone | **Status e código**: `create-checkout.test.ts:276-278` - `logged = message + ' ' + loggedDetail()`, `toContain('[400]')`, `toContain('invalid_phoneNumber')`; o formato `[status]: códigos` vem de `asaas-http.test.ts:90-93,104`. **Chave de API**: `asaas-http.test.ts:149-171` - em 5 cenários (400, 401, 500, corpo não-JSON, `fetch` que lança), todos com a chave no corpo ou na exceção, `expect(error.message).not.toContain(API_KEY)` (`:167`); o caso de uso não recebe a chave. **CPF**: `create-checkout.test.ts:280` - `not.toContain(RECIPIENT.cpf)`, mais `asaas-http.test.ts:168`. **E-mail**: `create-checkout.test.ts:279` - `not.toContain(RECIPIENT.email)`. **Telefone (gap da rodada 2, fechado)**: `create-checkout.test.ts:281` - `expect(logged).not.toContain(RECIPIENT.phone)`, com `RECIPIENT.phone = '11999999999'` (`:24`), o mesmo valor que chega em `request.customer.phone` (`create-checkout.ts:82-84` repassa o `recipient` sem transformar). A mesma lista de três vale nos dois casos do ASA-32 (`:250-252`), tanto na mensagem quanto no detalhe. M15, M11 e M16 morreram (ver sensor) | ✅ PASS |

### P2: Remover o Stripe

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| ASA-35 | Sem dependência `stripe` | `src/modules/checkout/infrastructure/payment-processor-removal.test.ts:27` - `names.filter(/stripe/i) toEqual([])` | ✅ PASS |
| ASA-36 | Não lê `STRIPE_*` | `payment-processor-removal.test.ts:31,35` - `filesMatching(/STRIPE_/i) toEqual([])`, `filesMatching(/stripe/i) toEqual([])` | ✅ PASS |
| ASA-37 | Rota `/api/stripe/webhook` não exposta | `asaas-webhook.int.test.ts:199-203` - `POST /stripe/webhook` responde com o mesmo status (405) e o mesmo corpo de uma rota inexistente. O design foi alinhado em `543c74f`; o spec não fixa o status | ✅ PASS |
| ASA-38 | Pedido sem campos `stripe*` | `order-repository.int.test.ts:308` - `attributes.filter(startsWith('stripe')) toEqual([])` | ✅ PASS |
| ASA-39 | Variável ausente → 500 com a mensagem exata + log com o nome | `tests/integration/checkout-config.int.test.ts:37-56` (each, as 4 variáveis + `staging` + `http://localhost:3000`) - `status toBe(500)`, `'Pagamento indisponível no momento.'`, `logError` contém o nome, `asaas.checkouts toHaveLength(0)` | ✅ PASS |
| ASA-40 | Token < 32 = ausente | `checkout-config.int.test.ts:42` (`'a'.repeat(31)`) → mesmas asserções de `:53-56` | ✅ PASS |

### Edge cases

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| ASA-41 | Aviso antes do checkout gravado → acha pela referência externa | `asaas-webhook.int.test.ts:189-191` - `updated true`, `paymentQueries toEqual([checkoutId])`, `paid/paid`; `order-repository.int.test.ts:272-275`; unit `handle-payment-notice.test.ts:119-137` | ✅ PASS |
| ASA-42 | Volta pela `cancelUrl` → carrinho mantém os itens | `cancelUrl` `/carrinho` (`checkout-session.int.test.ts:141`); `frontend/src/components/CheckoutSuccessPage/index.tsx:79` limpa só no estado `confirmed`; `frontend/src/components/CheckoutSuccessPage/index.test.tsx:82,93` - `clearCart not.toHaveBeenCalled()` | ✅ PASS |
| ASA-43 | Mesmo token > 60/min no mesmo IP → 429 | `checkout-status-rate-limit.int.test.ts:37` - `statuses[60] toBe(429)` | ✅ PASS |

**Status**: ✅ 43/43 ACs batem com o spec. 0 gaps, 0 spec-precision gaps.

### Payload/conjunction rule

- **Corpo enviado ao Asaas**: verificado pelo valor, campo a campo (`asaas-payment-gateway.test.ts:108-111,118-121,130,149-154,171-175,181-191`; HTTP `checkout-session.int.test.ts:68-73,99-103,137-142`).
- **Campos persistidos**: verificados pelo valor relido do banco (`asaas-webhook.int.test.ts:69-74,177-178`, `checkout-session.int.test.ts:84-87,118-126`, `order-repository.int.test.ts:220-223,265-266`).
- **Log do ASA-34**: o argumento `error` é verificado pelo valor (`create-checkout.test.ts:253,276-278`). A lista de ausências cobre os quatro itens do spec:
  - a chave, em `asaas-http.test.ts:167`;
  - CPF, e-mail e telefone, em `create-checkout.test.ts:250-252,279-281`.

---

## Discrimination Sensor

**Setup**:
- worktree temporária criada com `git worktree add --detach /tmp/claude-1000/s/752083685494/scratchpad/verifier-wt3 HEAD` (`59b4830`);
- `backend/node_modules` e `frontend/node_modules` ligados por symlink à árvore real;
- linha de base da worktree: 12 arquivos e 197 testes unitários passando, `tsc` do projeto com exit 0.

**Execução**: um script (`sensor3.py`, no scratchpad) aplicou cada mutante por substituição exata.
- Antes de rodar, conferiu que o trecho alvo aparecia uma vez só e que o `git diff` da worktree não estava vazio.
- Rodou `vitest run --config vitest.config.ts`.
- Reverteu com `git checkout -- <arquivo>` e conferiu que o arquivo voltou byte a byte. No fim, o `git diff` da worktree estava vazio.
- Os três mutantes de log (M15, M11 e M16) foram compilados com `./node_modules/.bin/tsc --noEmit -p tsconfig.json` e compilam (exit 0). Logo, quem os mata são os testes, não o tipo. O `npx tsc` do script resolveu para outro pacote e foi descartado como sinal.

| # | File:line | Description | Suite | Killed? |
| - | --------- | ----------- | ----- | ------- |
| M15 | `src/modules/checkout/application/create-checkout.ts:162` | Acrescenta `(${request.customer.phone})` à mensagem do `logger.error` (sobrevivente da rodada 2) | unit | ✅ Killed (3: ASA-32 ×2, ASA-34) |
| M11 | `create-checkout.ts:162` | `logger.error` sem o objeto `error` | unit | ✅ Killed (3: ASA-32 ×2, ASA-34) |
| M16 | `create-checkout.ts:162` | Mensagem intacta. O detalhe passa a ser `new Error(`${error.message} ${request.customer.email}`)`, ou seja, o e-mail vai no detalhe do erro, e não na mensagem | unit | ✅ Killed (3: ASA-32 ×2, ASA-34) |
| R1 | `src/modules/checkout/application/handle-payment-notice.ts:94` | `captured !== total` → `===`, invertendo a revisão por valor divergente (regressão) | unit | ✅ Killed (4: ASA-04/09/25/31 ×2, ASA-15, ASA-18) |
| R2 | `src/modules/checkout/infrastructure/asaas/asaas-payment-gateway.ts:123` | Checkout Pix com `chargeTypes: ['DETACHED','INSTALLMENT']` (regressão) | unit | ✅ Killed (1: ASA-01) |

**Sensor depth**: P0 manual (caminho de pagamento). Esta rodada mirou a correção, com os 3 mutantes de log, e acrescentou 2 regressões novas, que não tinham sido usadas nas rodadas 1 e 2. Ao longo das três rodadas foram 24 mutantes distintos: 17 na rodada 1, mais 4 novos na rodada 2 (M11b, M11c, M14 e M15) e 3 novos nesta (M16, R1 e R2). Os mortos nas rodadas anteriores não foram todos repetidos no HEAD. Mesmo assim, desde `703244e` o código de produção não mudou, e nenhuma asserção foi enfraquecida. O I4, que é o M11 aplicado na integração, continua sobrevivendo naquela camada, como registrado na rodada 2. Ele é morto no caso de uso, que é quem compõe o log.

**Result**: 5/5 killed - PASS ✅

**Isolation**:
- O `git status --porcelain` da árvore real foi gravado antes de começar e ficou idêntico depois da limpeza (`diff` vazio).
- Na limpeza, os symlinks foram removidos e a worktree também, com `git worktree remove --force` e `git worktree prune`. O `git worktree list` mostra só a árvore principal.
- Nenhum `git stash` foi usado.

---

## Code Quality

| Principle | Status |
| --------- | ------ |
| Minimum code | ✅ A correção tem 6 linhas, todas de teste, e 0 de produção |
| Surgical changes | ✅ `543c74f..HEAD` toca 1 arquivo |
| No scope creep | ✅ |
| Matches patterns | ✅ Usa as constantes `RECIPIENT.*` em vez de literais repetidos |
| Spec-anchored outcome check | ✅ Os quatro itens de ausência do ASA-34 são conferidos |
| Per-layer Coverage Expectation | ✅ |
| Every test maps to a spec requirement | ✅ |
| Documented guidelines followed | ✅ `.specs/STATE.md` AD-002..AD-007, `backend/vitest*.config.ts` |

Observações não bloqueantes, mantidas da rodada 2:
- `loggedDetail()` (`create-checkout.test.ts:285-288`) devolve `''` quando o detalhe não é um `Error`. Um detalhe que fosse um objeto simples com dado pessoal escaparia às asserções de ausência. Mas também falharia no `toContain('[503]')`/`toContain('[400]')`, a não ser que trouxesse o código. O logger de produção (`strapi.log`) só imprime `error.message`.
- O log do webhook (`src/api/pedido/controllers/pedido.ts:129`) continua sem asserção de conteúdo. Ele está fora do ASA-34, que trata da criação do checkout.

---

## Edge Cases

- [x] ASA-41: aviso antes de gravar o checkout, achado por `externalReference`
- [x] ASA-42: carrinho preservado ao voltar pela `cancelUrl`
- [x] ASA-43: 429 a partir da 61ª consulta

---

## Gate Check

| Command | Exit | Saída |
| ------- | ---- | ----- |
| `npm --prefix backend run typecheck` | 0 | ok |
| `npm --prefix backend run test:unit` | 0 | 12 files, 197 passed, 0 failed, 0 skipped |
| `npm --prefix backend run test:integration` | 0 | 10 files, 91 passed, 0 failed, 0 skipped (Postgres `embare-store-test-pg`, já em execução) |
| `npm --prefix frontend run lint` | 0 | 0 errors, 1 warning (`frontend/src/components/AddressForm/index.tsx:85`, `react-hooks/incompatible-library`; preexistente, fora do diff) |
| `npm --prefix frontend run typecheck` | 0 | ok |
| `npm --prefix frontend run test` | 0 | 7 files, 45 passed, 0 failed, 0 skipped |

- **Test count before feature**: 232 (126 + 64 + 42), segundo `.specs/features/pagamento-pix-parcelado/validation.md`
- **Test count rodada 2**: 333
- **Test count rodada 3**: 333 (197 + 91 + 45)
- **Delta**: +101 desde antes da feature, e 0 desde a rodada 2. A correção reforça asserções existentes:
  - o ASA-34 passa de 4 para 5 `expect`;
  - o ASA-32 troca 2 asserções só sobre a mensagem por 3, sobre a mensagem e o detalhe.

  Nenhuma asserção foi enfraquecida.
- **Skipped tests**: nenhum
- **Failures**: nenhuma

---

## Fix Plans

Nenhum.

---

## Requirement Traceability Update

Aplicado no `spec.md`: as 43 linhas foram de `| Execute | Implementing |` para `| Execute | Verified |`. No `tasks.md`, `**Status**: Draft` foi para `**Status**: Done`.

| Requirement | Previous Status | New Status |
| ----------- | --------------- | ---------- |
| ASA-01..ASA-43 | Implementing | ✅ Verified |

---

## Summary

**Overall**: ✅ Ready

**Spec-anchored check**: 43/43 ACs batem com o spec; 0 gaps; 0 spec-precision gaps
**Sensor**: 5/5 killed (M15, M11, M16, R1, R2)
**Gate**: 333 passed, 0 failed, 0 skipped; os 6 comandos saíram com 0

**What works**:
- todo o fluxo Pix e cartão em até 6x;
- o webhook autenticado e confirmado pela API;
- a página de sucesso por token;
- as garantias de estoque, cupom e estorno;
- a remoção do Stripe;
- o log de falha sem dado pessoal, agora com prova para os quatro itens do ASA-34.

**Issues found**: nenhum bloqueante.

**Next steps**:
- UAT manual no sandbox do Asaas, feito pela usuária por causa do reCAPTCHA;
- cadastro do webhook e das chaves de produção, que está no checklist de lançamento.

---

## Adendo: UAT no sandbox (22/12/2026)

**Verdict**: correção aplicada; UAT do cartão a repetir.

**O que a UAT achou**: um checkout de cartão pago em 6x deixou o pedido em `pending_payment`. O webhook chegou e foi autenticado, mas `GET /v3/payments?checkoutSession=<id>` devolveu 0 cobranças, embora as 6 parcelas tragam `checkoutSession`. O spike só tinha testado esse filtro com Pix. As parcelas estão em `GET /v3/installments?checkoutSession=<id>` → `GET /v3/payments?installment=<id>`.

**Correção**: `fetchPaymentSnapshot` consulta também os parcelamentos do checkout e as parcelas de cada um, juntando as cobranças sem repetir `id` (`backend/src/modules/checkout/infrastructure/asaas/asaas-payment-gateway.ts`). ASA-13 e o design foram atualizados. O stub de integração passou a reproduzir o comportamento real: parcelas não aparecem no filtro `checkoutSession` de `/payments`.

**Gate**: typecheck ok; unit 212 passed; integração 91 passed.

**Sensor**: 4/4 mutantes mortos (ignorar parcelas, não deduplicar, consultar parcelamento apagado, ignorar `hasMore`). Árvore restaurada e conferida pelo `git status`.

**UAT até aqui**: Pix pago → pedido `paid`, estoque baixado, página de sucesso correta. Cartão 6x → bug acima, corrigido.

### Segunda rodada da UAT: Pix expirado (22/12/2026)

**O que a UAT achou**: a correção acima tinha um defeito grave. `GET /v3/installments` ignora o filtro `checkoutSession` e devolve os parcelamentos da conta inteira. O aviso de expiração do pedido 6 (Pix, sem cobrança) puxou o parcelamento do pedido 5, e o pedido 6 virou `paid` com revisão por valor divergente, baixando estoque.

**Correção**: a conferência deixa de usar `/installments`. Busca as cobranças avulsas do checkout e as cobranças dos clientes do Asaas com o CPF do pedido (`customers?cpfCnpj=` → `payments?customer=`), e só conta cobrança com `checkoutSession` igual ao checkout do pedido. As listas são paginadas por `offset`, até 10 páginas. `OrderSnapshot` ganhou `customerCpf`, lido de `recipient_address`. A API pública de status continua sem dado pessoal.

**Gate**: typecheck ok; unit 215 passed; integração 92 passed, incluindo o caso da UAT (pedido expirado com parcelas pagas de outro pedido do mesmo CPF fica `canceled`).

**Sensor**: 6/6 mutantes mortos (contar cobrança de outro checkout, não buscar clientes, não paginar, não deduplicar, consultar cliente apagado, não passar o CPF). Árvore restaurada e conferida pelo `git status`.

**Limite descartado**: a página do Asaas trava e-mail, nome, CPF e celular enviados em `customerData`, então a cliente não troca o CPF.

### Terceira rodada da UAT: Pix expirado com o código novo (22/12/2026)

**Verdict**: PASS. O pedido 7 (Pix, R$ 97,86, mesmo CPF dos pedidos 4, 5 e 6) não foi pago; às 18:38 o aviso de expiração chegou, o backend respondeu 200 e o pedido ficou `canceled`/`unpaid`, sem revisão e sem baixa de estoque (brinco continuou em 2). A conferência no sandbox real deu 97,86 para o pedido 4, 162,77 para o 5 e 0 para o 6.

**UAT completa**: Pix pago, cartão em 6x e Pix expirado aprovados. O pedido 6 ficou `paid` no banco de dev por causa do defeito já corrigido; a usuária pediu para deixá-lo como está.
