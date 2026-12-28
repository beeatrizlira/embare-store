# E-mails do pedido (Resend) — Validação

**Date**: 2026-12-28
**Spec**: `.specs/features/emails-pedido/spec.md`
**Diff range**: `a48970d..1c20887` (branch `feat/emails-pedido`, 10 commits: b759e92 … cba044f + correção 1c20887)
**Rodada**: 2 de no máximo 3 (rodada 1 em `a48970d..cba044f`: FAIL por M22)
**Verifier**: sub-agente independente (autor ≠ verificador), evidence-or-zero

**Verdict**: PASS

Rodada 1 (`cba044f`): FAIL. O mutante M22 (notificar o pedido pago **dentro** da transação) sobreviveu, porque nenhum teste diferenciava MAIL-13.

Rodada 2 (`1c20887`): o commit `test(checkout): exige o aviso do pedido pago fora da transação` mexe só em testes (`fakes.ts`, `handle-payment-notice.test.ts`). O `FakeTransactionRunner` passou a expor `active`, o `FakeOrderPaidNotifier` grava `insideTransaction` e os 5 asserts exigem `insideTransaction: false`. M22 e a variante do caminho com revisão (M22b) foram mortos. Os 27 ACs têm evidência que bate com a spec.

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1 Formatação | ✅ Done | - |
| T2 Confirmação da cliente | ✅ Done | - |
| T3 Aviso da loja | ✅ Done | - |
| T4 Caso de uso | ✅ Done | - |
| T5 Checkout avisa o pedido pago | ✅ Done | lacuna da rodada 1 (MAIL-13) corrigida em `1c20887` |
| T6 Adaptador Resend | ✅ Done | - |
| T7 Fonte Strapi | ✅ Done | - |
| T8 Ligação ao webhook | ✅ Done | - |

---

## Spec-Anchored Acceptance Criteria

Caminhos abreviados: `OE` = `backend/src/modules/order-emails`, `CK` = `backend/src/modules/checkout`, `IT` = `backend/tests/integration`.

| AC | Resultado definido pela spec | `file:line` + asserção | Result |
| -- | ---------------------------- | ---------------------- | ------ |
| MAIL-01 | Assunto exato "Pedido {orderNumber} confirmado — Embare Pearls", enviado ao `customerEmail` | `OE/domain/customer-confirmation.test.ts:11` - `expect(build().subject).toBe('Pedido PED-20261228-ABC123 confirmado — Embare Pearls')`; `OE/application/send-order-paid-emails.test.ts:35-38` - `sentTo('ana@cliente.test')` `toMatchObject({ from, subject })`; `IT/order-emails-flow.int.test.ts:65-68` - `resend.to(CUSTOMER_EMAIL)` + `toMatchObject({ from: FROM, subject: \`Pedido ${order.orderNumber} confirmado — Embare Pearls\` })` | ✅ PASS |
| MAIL-02 | Número, itens (nome, variante, qtd, total da linha), subtotal, cupom/Pix só quando houver, frete, total, "Pix"/"Cartão de crédito" | `OE/domain/customer-confirmation.test.ts:19-27` (html e text: `'2x Brinco Pérola — Dourado'`, `'R$ 179,80'`, `'Subtotal: R$ 1.329,70'`, `'Frete: R$ 15,00'`, `'Total: R$ 1.344,70'`, `'Forma de pagamento: Pix'`); `:31` - `'Forma de pagamento: Cartão de crédito'`; `:38-39` - `not.toContain('Cupom')`/`'Desconto Pix'`; `:46-47` - `'Cupom BEMVINDA: − R$ 20,00'`, `'Desconto Pix: − R$ 66,49'`; `OE/domain/email-format.test.ts:38-39`; `IT/order-emails-source.int.test.ts:33-56` - `toEqual({...items, subtotal: 250, couponDiscount: 20, pixDiscount: 9, ...})` | ✅ PASS |
| MAIL-03 | Endereço em linhas (nome, rua+nº+compl., bairro, cidade/UF, CEP) + serviço com prazo em dias úteis | `OE/domain/customer-confirmation.test.ts:55-59` - `'Rua das Flores, 10 - Apto 2'`, `'Centro - Rio de Janeiro/RJ'`, `'CEP 20040-002'`, `'Correios PAC · prazo de 5 dias úteis'`; `:63` - `'prazo de 1 dia útil'`; `IT/order-emails-source.int.test.ts:53` - `addressLines: ['Cliente Teste', 'Rua A, 1 - Apto 45', 'Centro - Sao Paulo/SP', 'CEP 01001-000']` | ✅ PASS |
| MAIL-04 | Link `{STORE_PUBLIC_URL}/checkout/sucesso?pedido={publicToken}` com texto "Acompanhar pedido" | `OE/domain/customer-confirmation.test.ts:69` - `toContain(\`<a href="${STATUS_URL}">Acompanhar pedido</a>\`)`; `OE/application/send-order-paid-emails.test.ts:48-50` - `'Acompanhar pedido: https://loja.test/checkout/sucesso?pedido=tokenPublicoDoPedido12'`; `IT/order-emails-source.int.test.ts:36` - `publicToken: order.publicToken` | ✅ PASS |
| MAIL-05 | Pedido em revisão: a cliente recebe a mesma confirmação | `OE/application/send-order-paid-emails.test.ts:67-68` - `subject` `toBe('Pedido … confirmado — Embare Pearls')` e `text` `not.toContain('revisão')`; `IT/order-emails-flow.int.test.ts:87`; `CK/application/handle-payment-notice.test.ts:227,244,260` - `notifier.notified` `toEqual([{ …, needsReview: true }])` | ✅ PASS |
| MAIL-06 | Remetente = `EMAIL_FROM` | `OE/application/send-order-paid-emails.test.ts:36,40` - `from: 'Embare Pearls <pedidos@loja.test>'`; `OE/infrastructure/resend/resend-email-sender.test.ts:48-54` - corpo `toEqual({ from, to: [..], subject, html, text })`; `IT/order-emails-flow.int.test.ts:68,70` - `from: FROM` | ✅ PASS |
| MAIL-07 | Assunto exato "Novo pedido {orderNumber} — {total em R$}" para `STORE_NOTIFICATION_EMAIL` | `OE/domain/store-notice.test.ts:9-11` - `toBe('Novo pedido PED-20261228-ABC123 — R$ 1.344,70')`; `OE/application/send-order-paid-emails.test.ts:39-42`; `IT/order-emails-flow.int.test.ts:70` - `subject: \`Novo pedido ${order.orderNumber} — R$ 100,00\`` | ✅ PASS |
| MAIL-08 | Assunto exato "Pedido {orderNumber} precisa de revisão" | `OE/domain/store-notice.test.ts:21`; `OE/application/send-order-paid-emails.test.ts:69`; `IT/order-emails-flow.int.test.ts:89` | ✅ PASS |
| MAIL-09 | Número, nome e e-mail da cliente, total, pagamento, itens (nome, variante, qtd) | `OE/domain/store-notice.test.ts:29-35` (html e text: `'Cliente: Ana Souza'`, `'E-mail: ana@cliente.test'`, `'Total: R$ 1.344,70'`, `'Forma de pagamento: Cartão de crédito'`, `'2x Brinco Pérola — Dourado'`) | ✅ PASS |
| MAIL-10 | Aviso de revisão traz o motivo gravado no pedido | `OE/domain/store-notice.test.ts:46` - `'Motivo: [2026-12-28T10:00:00.000Z] Pagamento sem estoque.'`; `IT/order-emails-source.int.test.ts:67-68` - `reviewReason` `toBe(notes gravada)`; `IT/order-emails-flow.int.test.ts:90` - `toContain('Pagamento confirmado sem estoque suficiente')` | ✅ PASS |
| MAIL-11 | Link `{STRAPI_PUBLIC_URL}/admin/pedidos/{id}` com texto "Abrir no admin" (ou `PUBLIC_URL`) | `OE/domain/store-notice.test.ts:69-70` - `\`<a href="${ADMIN_URL}">Abrir no admin</a>\``; `OE/application/send-order-paid-emails.test.ts:78`; `OE/infrastructure/container.test.ts:58-60` (PUBLIC_URL); `IT/order-emails-flow.int.test.ts:71` - `'Abrir no admin: http://127.0.0.1:1340/admin/pedidos/${order.id}'` | ✅ PASS |
| MAIL-12 | Sem as duas URLs: sem o link | `OE/domain/store-notice.test.ts:76-77`; `OE/application/send-order-paid-emails.test.ts:84`; `OE/infrastructure/container.test.ts:61` - `toBeNull()`; `IT/order-emails-flow.int.test.ts:200` | ✅ PASS |
| MAIL-13 | Envio só depois da confirmação gravada, **fora da transação** | `CK/application/handle-payment-notice.test.ts:200,274` - `notifier.notified` `toEqual([{ …, status: 'paid', needsReview: false, insideTransaction: false }])`; `:227,244,260` - `toEqual([{ …, status: 'paid', needsReview: true, insideTransaction: false }])` (depois de `flagForReview`). O `insideTransaction` vem de `FakeTransactionRunner.active` (`CK/application/testing/fakes.ts:157,164,171`), que só fica ligado enquanto o callback roda, e é lido em `fakes.ts:360`. M22 e M22b mortos | ✅ PASS |
| MAIL-14 | Log com pedido, tipo e status HTTP (ou "sem resposta"); sem nova tentativa; limite de 10 s | `OE/application/send-order-paid-emails.test.ts:94` - `toEqual(['[email] pedido 12: falha ao enviar confirmação (Resend HTTP 500)'])`; `:96` - `attempts` `toEqual(['ana@cliente.test', 'dona@loja.test'])` (uma tentativa cada); `:104` - `'(Resend sem resposta)'`; `OE/infrastructure/resend/resend-email-sender.test.ts:63-64` - `AbortSignal.timeout` `toHaveBeenCalledWith(10_000)`; `:74-75,83-84,92-93`; `IT/order-emails-flow.int.test.ts:121-127` - as duas linhas de erro e `resend.calls` `toHaveLength(2)` | ✅ PASS |
| MAIL-15 | Falha no e-mail não muda pagamento, estoque, revisão, etiqueta | `IT/order-emails-flow.int.test.ts:128-130` - `toMatchObject({ status: 'paid', paymentStatus: 'paid', stockApplied: true })`, `stocksOf` `toEqual([2, 2])`, `label` `toHaveBeenCalledWith(order.id)` (HTTP 500 e rede). A marcação de revisão com Resend falhando não é testada (ver gap 3) | ✅ PASS |
| MAIL-16 | Falha de um e-mail não impede o outro | `OE/application/send-order-paid-emails.test.ts:95` - `sent` `toEqual(['dona@loja.test'])`; `:105` - `toEqual(['ana@cliente.test'])` | ✅ PASS |
| MAIL-17 | Webhook repetido de pedido já pago: nenhum e-mail | `CK/application/handle-payment-notice.test.ts:213` - `notifier.notified` `toHaveLength(1)` após o segundo aviso; `:298`, `:313`; `IT/order-emails-flow.int.test.ts:102-103` - `resend.calls` `toHaveLength(2)` após o reenvio | ✅ PASS |
| MAIL-18 | Sem `RESEND_API_KEY`/`EMAIL_FROM`: nada sai; aviso "[email] envio desligado: falta {var}" | `OE/infrastructure/container.test.ts:18,22,26-29` - textos exatos; `:41-42` - `readEmailConfig` `toBeNull()`; `IT/order-emails-flow.int.test.ts:157-158` - `resend.calls` `toEqual([])`; `:167` - bootstrap registra `'[email] envio desligado: falta RESEND_API_KEY'` | ✅ PASS |
| MAIL-19 | Sem só `STORE_NOTIFICATION_EMAIL`: só a confirmação; aviso exato na inicialização | `OE/infrastructure/container.test.ts:33-35`; `OE/application/send-order-paid-emails.test.ts:113`; `IT/order-emails-flow.int.test.ts:179` - `toEqual([[CUSTOMER_EMAIL]])`; `:188` - bootstrap registra `'[email] aviso da loja desligado: falta STORE_NOTIFICATION_EMAIL'` | ✅ PASS |
| MAIL-20 | Escape no HTML de nome, endereço, produto, variante, cupom, motivo | `OE/domain/email-format.test.ts:6`; `OE/domain/customer-confirmation.test.ts:87-92` - `'&lt;b&gt;Ana&lt;/b&gt;'`, `'&lt;script&gt;x&lt;/script&gt;'`, `'Brinco &lt;i&gt; — &quot;Ouro&quot;'`, `'Cupom A&amp;B'`; `OE/domain/store-notice.test.ts:94-98` - motivo `'Motivo: &lt;script&gt;alert(1)&lt;/script&gt;'` | ✅ PASS |
| MAIL-21 | Sem CPF nem telefone | `IT/order-emails-source.int.test.ts:76-77` - `not.toContain(RECIPIENT.cpf)` / `RECIPIENT.phone` sobre os dados do e-mail; estrutural: `OrderEmailData` (`OE/domain/order-email.ts:12-32`) não tem campo de CPF/telefone, e os builders só leem esse tipo | ✅ PASS |
| MAIL-22 | Logs só com id, tipo e resultado | `OE/application/send-order-paid-emails.test.ts:56-59` - `infos` `toEqual([...])` exato; `:142-145` - sem e-mail, nome, rua, CEP; `IT/order-emails-flow.int.test.ts:143-145` - `expectNoPersonalData` + sem o e-mail da loja | ✅ PASS |
| MAIL-23 | Nunca logar a `RESEND_API_KEY` | `OE/infrastructure/resend/resend-email-sender.test.ts:106-108` - mensagem, stack e `cause` sem a chave; `IT/order-emails-flow.int.test.ts:146` - `not.toContain(API_KEY)` | ✅ PASS |
| MAIL-24 | Sem variante: só o nome, sem separador | `OE/domain/email-format.test.ts:31-32`; `OE/domain/customer-confirmation.test.ts:102-103` - `'1x Colar Fino: R$ 10,00'` e `not.toContain('Colar Fino —')` | ✅ PASS |
| MAIL-25 | Sem motivo: "Motivo não informado." | `OE/domain/store-notice.test.ts:54-55` | ✅ PASS |
| MAIL-26 | Sem `customerEmail`: não envia a confirmação, log exato, envia o aviso | `OE/application/send-order-paid-emails.test.ts:121-122` - `warnings` `toEqual(['[email] pedido 12: confirmação sem destinatário'])`, `sent` `toEqual(['dona@loja.test'])` | ✅ PASS |
| MAIL-27 | Dinheiro em `R$ 1.234,56` | `OE/domain/email-format.test.ts:16` - `toBe('R$ 1.234,56')` (espaço comum); `:20-21` | ✅ PASS |

**Status**: ✅ Todos os ACs cobertos. 27/27 ACs com evidência que bate com a spec; nenhum spec-precision gap. A lacuna MAIL-13 da rodada 1 foi fechada em `1c20887`.

---

## Discrimination Sensor

Executado num `git worktree` isolado em `cba044f` (`/tmp/claude-1000/s/752083685494/scratchpad/verifier-wt`). Os mutantes unitários rodaram com `npx vitest run` nos 7 arquivos de teste da feature; os de integração com `flock … npx vitest run --config vitest.integration.config.ts` nos arquivos `order-emails-*.int.test.ts`. Antes, o worktree sem mutação passou: unitários 84/84, integração 15/15. Na rodada 2, M22 e M22b rodaram num novo worktree isolado em `1c20887`, só com unitários, porque o commit de correção não muda código de produção nem testes de integração. O worktree sem mutação passou 84/84.

| # | File:line | Descrição | Killed? |
| - | --------- | --------- | ------- |
| M1 | `OE/domain/email-format.ts:18` | `formatMoney` sem trocar o NBSP por espaço comum | ✅ Killed |
| M2 | `OE/domain/email-format.ts:23` | `itemLabel` sempre com " — " | ✅ Killed |
| M3 | `OE/domain/order-email.ts:52` | parágrafos do HTML sem `escapeHtml` | ✅ Killed |
| M4 | `OE/domain/customer-confirmation.ts:24` | `couponDiscount > 0` → `>= 0` (linha do cupom sempre) | ✅ Killed |
| M5 | `OE/domain/customer-confirmation.ts:13` | serviço de entrega sem o prazo | ✅ Killed |
| M6 | `OE/domain/store-notice.ts:13` | assuntos de revisão e de pedido novo trocados | ✅ Killed |
| M7 | `OE/domain/store-notice.ts:9` | sem o fallback "Motivo não informado." | ✅ Killed |
| M8 | `OE/domain/store-notice.ts:40` | link "Abrir no admin" sempre presente | ✅ Killed |
| M9 | `OE/application/send-order-paid-emails.ts:59` | falha relançada (o segundo e-mail não sai) | ✅ Killed |
| M10 | `OE/application/send-order-paid-emails.ts:38` | aviso da loja sem checar `storeEmail` | ✅ Killed |
| M11 | `OE/application/send-order-paid-emails.ts:56` | log de envio com o endereço do destinatário | ✅ Killed |
| M12 | `OE/application/send-order-paid-emails.ts:55` | nova tentativa após falha | ✅ Killed |
| M13 | `OE/application/send-order-paid-emails.ts:44` | link da cliente com o id no lugar do `publicToken` | ✅ Killed |
| M14 | `OE/application/send-order-paid-emails.ts:35` | sem `customerEmail` também não envia o aviso da loja | ✅ Killed |
| M15 | `OE/infrastructure/resend/resend-email-sender.ts:4` | timeout 10 s → 30 s | ✅ Killed |
| M16 | `OE/infrastructure/resend/resend-email-sender.ts:28` | resposta não-OK tratada como sucesso | ✅ Killed |
| M17 | `OE/infrastructure/resend/resend-email-sender.ts:24-25` | erro de rede relançado cru (com a chave) | ✅ Killed |
| M18 | `OE/infrastructure/resend/resend-email-sender.ts:18` | `to` errado no corpo do Resend | ✅ Killed |
| M19 | `CK/application/handle-payment-notice.ts:102` | sem notificação no caminho de revisão | ✅ Killed |
| M20 | `CK/application/handle-payment-notice.ts:94` | notifica também o aviso repetido (`!claimed`) | ✅ Killed |
| M21 | `CK/application/handle-payment-notice.ts:100` | notifica antes de `flagForReview` | ✅ Killed |
| M22 | `CK/application/handle-payment-notice.ts:77` + `:107` | notificação movida para dentro do callback de `transactions.run` (caminho sem revisão) e removida depois de `labels.schedule` | Rodada 1 (`cba044f`): ❌ Survived (unidade 84/84; integração 11/11). Rodada 2 (`1c20887`): ✅ Killed (3 falhas: pix, card, ASA-30; diff `insideTransaction: true`) |
| M22b | `CK/application/handle-payment-notice.ts:77`, `:90` + `:102` | variante do caminho com revisão: notificação dentro dos dois callbacks de `transactions.run` (cupom estourado, sem estoque, valor divergente) e removida depois de `flagForReview` | ✅ Killed na rodada 2 (3 falhas: ASA-18, ASA-26, ASA-25; diff `insideTransaction: true`) |
| M23 | `OE/infrastructure/container.ts:17` | sem o aviso de MAIL-19 | ✅ Killed |
| M24 | `OE/infrastructure/container.ts:29` | link do admin ignora `PUBLIC_URL` | ✅ Killed |
| M25 | `OE/infrastructure/container.ts:10` | `EMAIL_FROM` deixa de ser obrigatório | ✅ Killed |
| I1 | `CK/infrastructure/strapi/order-paid-notifier.ts:10-11` | notificador do checkout não chama o caso de uso | ✅ Killed (8 testes de integração) |
| I2 | `backend/src/index.ts:264` | bootstrap sem os avisos de configuração | ✅ Killed |
| I3 | `OE/infrastructure/strapi/order-email-source.ts:48` | fonte Strapi devolve `reviewReason: null` | ✅ Killed |
| I4 | `OE/infrastructure/strapi/order-email-source.ts:27` | fonte Strapi usa o id como `publicToken` | ✅ Killed |

**Sensor depth**: P0-full (pagamento): 30 mutações manuais, cobrindo os builders do domínio, o caso de uso, o adaptador do Resend, os pontos de chamada no `HandlePaymentNotice`, o container/avisos, o notificador, o bootstrap e a fonte Strapi.
**Result**: 30/30 killed no estado final (`1c20887`). M22 sobreviveu na rodada 1 e foi morto na rodada 2. ✅ PASS

**Isolamento**: nas duas rodadas, `git status --porcelain` do repositório real capturado antes = depois (diff vazio). Worktrees removidos com `git worktree remove --force`; `node_modules` reais intactos.

---

## Code Quality

| Principle | Status |
| --------- | ------ |
| Minimum code | ✅ |
| Surgical changes (checkout: 1 porta, 2 chamadas, 1 linha no container) | ✅ |
| No scope creep | ✅ |
| Matches patterns (`label-scheduler.ts`, `melhorEnvio.ts`, fakes do checkout) | ✅ |
| Spec-anchored outcome check (asserted values match spec) | ✅ (assuntos, logs e formatos com igualdade exata) |
| Per-layer Coverage Expectation met | ✅ (MAIL-13 coberto desde `1c20887`) |
| Every test maps to a spec requirement | ✅ (o teste "pedido que não existe mais" mapeia para a linha "Pedido some" do Error Handling do design) |
| Documented guidelines followed: `.specs/STATE.md` AD-005, AD-006, AD-010 | ✅ |

---

## Edge Cases

- [x] MAIL-24 item sem variante: tratado e testado
- [x] MAIL-25 sem motivo gravado: tratado e testado
- [x] MAIL-26 sem `customerEmail`: tratado e testado (só na unidade, o que basta: a lógica fica no caso de uso)
- [x] MAIL-27 formato de dinheiro: tratado e testado
- [x] ASA-30 (pago depois de cancelado) envia os e-mails: `CK/application/handle-payment-notice.test.ts:274`

---

## Gate Check

Rodada 2, na árvore real em `1c20887` (somente leitura), em `backend/`: `npm run typecheck` exit 0; `npx vitest run` com 29 arquivos e 515 testes, todos passando. A integração não foi rodada de novo porque `1c20887` só muda testes unitários e fakes; o resultado da rodada 1 (234/234) continua valendo.

Rodada 1, na árvore real em `cba044f` (somente leitura), em `backend/`:

- `npm run typecheck`: exit 0
- `npx vitest run`: **29 arquivos, 515 testes passaram**, 0 falhas, 0 ignorados
- `flock … npm run test:integration`: **19 arquivos, 234 testes passaram**, 0 falhas, 0 ignorados
- **Unitários antes da feature** (`a48970d`): 23 arquivos, 455 testes. **Depois**: 29 arquivos, 515 testes. **Delta**: +60 (nenhum teste removido; os 9 testes antigos de `handle-payment-notice` só ganharam asserções)
- `npm run build` (parte do gate Build): não rodado por este verificador (o pedido limitou os gates a typecheck, unitários e integração). A integração já compila o Strapi com `compileStrapi` no global setup.

---

## Fix Plans

### Fix 1 (rodada 1): provar que o notificador roda depois do commit (MAIL-13): ✅ aplicado em `1c20887`

- **Root cause**: o `FakeTransactionRunner` não informava se havia transação aberta.
- **Correção**: `active` no runner falso, `insideTransaction` no notificador falso e `insideTransaction: false` em `handle-payment-notice.test.ts:200,227,244,260,274`.
- **Verificado**: M22 e M22b mortos na rodada 2.

Nenhuma correção pendente.

---

## Requirement Traceability Update

| Requirement | Previous Status | New Status |
| ----------- | --------------- | ---------- |
| MAIL-01 … MAIL-27 | Pending | ✅ Verified |

---

## Gaps e observações

Nenhuma lacuna bloqueante. Os itens 2 a 4 são observações e não bloqueiam a entrega.

1. ~~**MAIL-13: "fora da transação" sem teste que diferencie.**~~ Corrigido em `1c20887` (rodada 2); M22 e M22b mortos.
2. (Menor) **MAIL-21 só é verificado sobre os dados (`OrderEmailData`), não sobre o corpo enviado ao Resend.** `IT/order-emails-source.int.test.ts:76-77`. O tipo de domínio já impede o vazamento, então não bloqueia. Opcional: no teste de fluxo, conferir `RECIPIENT.cpf`/`RECIPIENT.phone` fora de `body.html` e `body.text`.
3. (Menor) **MAIL-15 com pedido em revisão e Resend falhando não tem teste.** `IT/order-emails-flow.int.test.ts:107-133` cobre só o caminho sem revisão. Pela construção, a revisão já está gravada antes da notificação (M21 foi morto), então não bloqueia.
4. (Observação, fora dos ACs) `STORE_PUBLIC_URL` vazia gera um link relativo `/checkout/sucesso?...` sem aviso na inicialização (`OE/infrastructure/container.ts:28`). A spec não trata o caso.

---

## Summary

**Overall**: ✅ Ready

**Spec-anchored check**: 27/27 ACs batem com o resultado da spec; 0 spec-precision gaps
**Sensor**: 30/30 mutações mortas no estado final (M22 sobreviveu na rodada 1; morto na rodada 2 junto com a variante M22b)
**Gate**: typecheck ok; 515 unitários (rodada 2) e 234 de integração (rodada 1; `1c20887` só mexe em testes unitários) passaram, 0 falhas

**What works**: assuntos, conteúdo, escape, formato de dinheiro, links, omissões, logs sem dado pessoal nem chave, independência entre os dois e-mails, nenhuma nova tentativa, timeout de 10 s, avisos de configuração, idempotência no webhook repetido, notificação depois do commit e fora da transação, e o pagamento, o estoque e a etiqueta seguem iguais com o Resend fora do ar.

**Issues found**: nenhum bloqueante; observações 2–4 acima.

**Next steps**: atualizar a rastreabilidade em `spec.md` (MAIL-01…27 → Verified) e decidir merge/push com a dona do projeto.
