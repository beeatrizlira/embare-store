# E-mails do pedido (Resend) — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/emails-pedido/design.md`
**Status**: In Progress
**Branch**: `feat/emails-pedido` (local; push só com autorização)

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `.specs/STATE.md` AD-005 (Vitest; unitários com fakes; integração em Postgres real), AD-006 (TypeScript estrito em `src/modules`), `backend/vitest.config.ts`, `backend/vitest.integration.config.ts`. Amostras: `backend/src/modules/checkout/**/*.test.ts`, `backend/src/modules/orders/**/*.test.ts`, `backend/src/services/melhorEnvio.test.ts`, `backend/tests/integration/*.int.test.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Domínio (`modules/order-emails/domain`) | unit | Todos os ramos; 1:1 com os ACs; todos os edge cases listados | `backend/src/modules/order-emails/domain/*.test.ts` | `npm run test:unit` |
| Aplicação (`order-emails/application`, `checkout/application`) | unit | Todos os ramos com fakes; 1:1 com os ACs; conteúdo exato do log | `backend/src/modules/*/application/*.test.ts` | `npm run test:unit` |
| Adaptador Resend | unit | Requisição enviada, sucesso, erro HTTP, timeout/rede, chave fora da mensagem de erro | `backend/src/modules/order-emails/infrastructure/resend/*.test.ts` | `npm run test:unit` |
| Fonte Strapi, container e notificador | integration | Leitura em Postgres real; fluxo do webhook até o Resend falso: sucesso, falha, repetição, revisão, configuração ausente | `backend/tests/integration/*.int.test.ts` | `flock <lock> npm run test:integration` |
| `.env.example`, `src/index.ts` (só a chamada) | none | - | - | build gate |

## Gate Check Commands

> Generated from codebase - confirm before Execute. Todos rodam dentro de `backend/`. `<lock>` = `/tmp/claude-1000/s/752083685494/scratchpad/integration.lock`.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Tarefas só com testes unitários | `npm run typecheck && npm run test:unit` |
| Full | Tarefas com testes de integração | `npm run typecheck && npm run test:unit && flock <lock> npm run test:integration` |
| Build | Fim de fase e última tarefa | Full + `npm run build` |

---

## Execution Plan

Fases em sequência; tarefas em ordem dentro de cada fase.

### Phase 1: Domínio

```
T1 → T2 → T3
```

### Phase 2: Aplicação

```
T3 → T4 → T5
```

### Phase 3: Infraestrutura

```
T5 → T6 → T7 → T8
```

---

## Task Breakdown

### T1: Formatação dos e-mails

**What**: `escapeHtml`, `formatMoney`, `itemLabel` e `paymentMethodLabel`.
**Where**: `backend/src/modules/order-emails/domain/email-format.ts`
**Depends on**: None
**Reuses**: nada; funções puras
**Requirement**: MAIL-20, MAIL-24, MAIL-27

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `escapeHtml` troca `& < > " '` pelas entidades
- [x] `formatMoney(1234.56)` devolve `R$ 1.234,56` com espaço comum
- [x] `itemLabel` devolve `Nome — Variante` e, sem variante, só `Nome`
- [x] `paymentMethodLabel` devolve "Pix" e "Cartão de crédito"
- [x] Gate check passes: Quick

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done
**Commit**: `feat(emails): adiciona a formatação dos e-mails do pedido`

---

### T2: Conteúdo da confirmação para a cliente

**What**: `buildCustomerConfirmation(order, { statusUrl })` devolvendo assunto, HTML e texto.
**Where**: `backend/src/modules/order-emails/domain/customer-confirmation.ts`
**Depends on**: T1
**Reuses**: `email-format.ts`
**Requirement**: MAIL-01, MAIL-02, MAIL-03, MAIL-04, MAIL-20, MAIL-24, MAIL-27

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Assunto "Pedido {orderNumber} confirmado — Embare Pearls"
- [x] HTML e texto têm número, itens, subtotal, cupom e Pix só quando houver, frete, total, forma de pagamento, endereço em linhas, serviço com prazo em dias úteis e o link "Acompanhar pedido"
- [x] Texto do pedido aparece escapado no HTML
- [x] Gate check passes: Quick

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done
**Commit**: `feat(emails): monta a confirmação do pedido para a cliente`

---

### T3: Conteúdo do aviso para a loja

**What**: `buildStoreNotice(order, { adminUrl })` com assunto de pedido novo ou de revisão.
**Where**: `backend/src/modules/order-emails/domain/store-notice.ts`
**Depends on**: T2
**Reuses**: `email-format.ts`
**Requirement**: MAIL-07, MAIL-08, MAIL-09, MAIL-10, MAIL-11, MAIL-12, MAIL-20, MAIL-25

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Assunto "Novo pedido {orderNumber} — R$ …" sem revisão e "Pedido {orderNumber} precisa de revisão" com revisão
- [x] Corpo tem número, nome e e-mail da cliente, total, forma de pagamento e itens com quantidade
- [x] Revisão mostra o motivo gravado ou "Motivo não informado."
- [x] Link "Abrir no admin" só quando `adminUrl` vem preenchida
- [x] Texto do pedido escapado
- [x] Gate check passes: Quick

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done
**Commit**: `feat(emails): monta o aviso de pedido pago para a loja`

---

### T4: Caso de uso que envia os e-mails do pedido pago

**What**: `SendOrderPaidEmails` com as portas `OrderEmailSource`, `EmailSender` e `Logger`, e fakes em `application/testing`.
**Where**: `backend/src/modules/order-emails/application/send-order-paid-emails.ts`
**Depends on**: T3
**Reuses**: fakes no estilo de `modules/orders/application/testing`
**Requirement**: MAIL-01, MAIL-05, MAIL-06, MAIL-07, MAIL-08, MAIL-14, MAIL-16, MAIL-19, MAIL-22, MAIL-26

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Envia a confirmação ao e-mail da cliente e o aviso ao e-mail da loja, os dois com `from` da configuração
- [x] Pedido em revisão recebe a mesma confirmação e o aviso de revisão
- [x] Falha num envio vira log com pedido, tipo e status (ou "sem resposta") e o outro e-mail sai mesmo assim
- [x] Sem e-mail da loja na configuração, só a confirmação sai
- [x] Sem e-mail da cliente, registra "[email] pedido {id}: confirmação sem destinatário" e envia o aviso
- [x] Nenhum log contém e-mail, nome ou endereço
- [x] Gate check passes: Quick

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done
**Commit**: `feat(emails): envia a confirmação e o aviso do pedido pago`

---

### T5: Checkout avisa o pedido pago

**What**: Porta `OrderPaidNotifier` em `HandlePaymentNotice`, chamada depois da transição para pago nos caminhos com e sem revisão.
**Where**: `backend/src/modules/checkout/application/handle-payment-notice.ts`
**Depends on**: T4
**Reuses**: padrão de `LabelScheduler`
**Requirement**: MAIL-05, MAIL-08, MAIL-13, MAIL-15, MAIL-17

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Pagamento confirmado chama o notificador uma vez, depois da transação e, com revisão, depois de `flagForReview`
- [x] Aviso repetido de pedido já pago não chama o notificador
- [x] Reembolso, expiração e cancelamento não chamam o notificador
- [x] Estoque, revisão e etiqueta continuam iguais aos testes existentes
- [x] Gate check passes: Quick

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done
**Commit**: `feat(checkout): avisa o pedido pago pela porta OrderPaidNotifier`

---

### T6: Adaptador do Resend

**What**: `ResendEmailSender.send` com `POST https://api.resend.com/emails`, limite de 10 s e `EmailSendError(httpStatus | null)`.
**Where**: `backend/src/modules/order-emails/infrastructure/resend/resend-email-sender.ts`
**Depends on**: T5
**Reuses**: estilo de `src/services/melhorEnvio.ts` (`fetch` + `AbortSignal.timeout`)
**Requirement**: MAIL-06, MAIL-14, MAIL-23

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Requisição com `Authorization: Bearer`, `Content-Type: application/json` e corpo `{ from, to: [to], subject, html, text }`
- [x] Resposta não-OK lança `EmailSendError` com o status; timeout e erro de rede lançam com status null
- [x] A mensagem do erro não contém a chave
- [x] Gate check passes: Quick

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done
**Commit**: `feat(emails): envia e-mails pela API do Resend`

---

### T7: Fonte Strapi dos dados do e-mail

**What**: `StrapiOrderEmailSource.find(id)` montando `OrderEmailData` a partir do pedido gravado.
**Where**: `backend/src/modules/order-emails/infrastructure/strapi/order-email-source.ts`
**Depends on**: T6
**Reuses**: `StrapiAdminOrderRepository.findById`, `formatAddressLines`
**Requirement**: MAIL-02, MAIL-03, MAIL-04, MAIL-10, MAIL-21

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Pedido real no Postgres vira `OrderEmailData` com itens, valores, frete, endereço sem CPF e telefone, motivo da revisão e `publicToken`
- [x] Id inexistente devolve null
- [x] Gate check passes: Full

**Tests**: integration
**Gate**: full
**Status**: ✅ Done
**Commit**: `feat(emails): lê os dados do e-mail a partir do pedido gravado`

---

### T8: Ligar os e-mails ao webhook

**What**: Container do módulo (configuração, avisos de inicialização), notificador do checkout com `setImmediate`, chamada no `bootstrap` e variáveis no `.env.example`.
**Where**: `backend/src/modules/order-emails/infrastructure/container.ts`
**Depends on**: T7
**Reuses**: `label-scheduler.ts`, `resolvePublicAssetBaseUrl`, stub de `fetch` dos testes
**Requirement**: MAIL-01, MAIL-07, MAIL-08, MAIL-11, MAIL-12, MAIL-13, MAIL-14, MAIL-15, MAIL-17, MAIL-18, MAIL-19, MAIL-22, MAIL-23

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Webhook de pagamento confirmado gera um e-mail para a cliente e um para a loja no Resend falso
- [x] Pedido sem estoque gera "Pedido … precisa de revisão" com o motivo
- [x] Resend respondendo 500: pedido pago, estoque baixado, etiqueta agendada e uma linha de erro por e-mail
- [x] Webhook repetido não gera e-mail novo
- [x] Sem `RESEND_API_KEY` nada é enviado; avisos de inicialização com os textos de MAIL-18 e MAIL-19
- [x] Link do admin com `STRAPI_PUBLIC_URL`; sem ela, sem link
- [x] Logs sem dado pessoal e sem a chave
- [x] Gate check passes: Build

**Tests**: integration
**Gate**: build
**Status**: ✅ Done
**Commit**: `feat(emails): envia os e-mails quando o webhook confirma o pagamento`

---

## Validação pré-aprovação

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T1 | None | início da fase 1 | ✅ Match |
| T2 | T1 | T1 → T2 | ✅ Match |
| T3 | T2 | T2 → T3 | ✅ Match |
| T4 | T3 | T3 → T4 | ✅ Match |
| T5 | T4 | T4 → T5 | ✅ Match |
| T6 | T5 | T5 → T6 | ✅ Match |
| T7 | T6 | T6 → T7 | ✅ Match |
| T8 | T7 | T7 → T8 | ✅ Match |

| Task | Code Layer | Matrix Requires | Task Says | Status |
| ---- | ---------- | --------------- | --------- | ------ |
| T1–T3 | Domínio | unit | unit | ✅ OK |
| T4–T5 | Aplicação | unit | unit | ✅ OK |
| T6 | Adaptador Resend | unit | unit | ✅ OK |
| T7 | Fonte Strapi | integration | integration | ✅ OK |
| T8 | Container e notificador | integration | integration | ✅ OK |
