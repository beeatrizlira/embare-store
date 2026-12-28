# Gestão de pedidos no admin do Strapi — Relatório de validação (rodada 2)

## Validation: pedidos-admin (rodada 2) - PASS ✅

**Date**: 2026-12-28
**Spec**: `.specs/features/pedidos-admin/spec.md`
**Diff range**: `main..feat/pedidos-admin` = `a30c833..5b3b315` (29 commits, 55 arquivos, +7172 −88). Correções desta rodada: `0a12de4..5b3b315` (8 commits, 20 arquivos, +309 −68)
**Verifier**: independent sub-agent (author ≠ verifier), rodada 2 de 3

As duas falhas da rodada 1 estão fechadas. M7a e M18, reaplicados sem mudança, agora são mortos. Os 13 mutantes novos também, todos no código e nos testes mexidos nesta rodada. Os 8 commits fazem o que dizem, conferido no diff e por mutação. Sobram quatro pontos menores, nenhum bloqueante: uma premissa da spec ficou desatualizada, o teste HTTP do log das ações ainda filtra pelo prefixo, a spec não diz o que acontece com o erro 400 do código de rastreio em PED-63, e o cabeçalho do `tasks.md` não foi atualizado.

Resultado:
- **ACs**: 62/67 cobertos por teste que afirma o resultado da spec. Os outros 5 são só por inspeção e build, como a spec decidiu: PED-01, PED-58, PED-61 e PED-62, e em PED-63 o comportamento do componente (as mensagens têm teste). Nenhum gap.
- **Gates**: typecheck ok; unit 449 passed; integração 214 passed; `npm run build` ok.
- **Sensor**: 15 mutantes nesta rodada, 15 mortos (M7a, M18 e N1–N11). Nas duas rodadas: 32 mutantes distintos, 32 mortos no código atual.

---

## Correções da rodada 1 conferidas

| Correção alegada | Commit | Conferido | Evidência |
| ---------------- | ------ | --------- | --------- |
| Log sem dado pessoal em todas as chamadas, não só nas com o prefixo | `aafbb9e` | ✅ O helper espiona todos os níveis do `strapi.log` e do `console` e serializa todos os argumentos | `backend/tests/integration/support/logs.ts:27-44`; usado em `orders-admin-label.int.test.ts:248-270` e `orders-label-automatic.int.test.ts:70-80,91-110`. M7a, N10a e N10b mortos |
| Etiqueta expirada no Melhor Envio | `50b1ce9` | ✅ O stub ganhou o estado `expired` (`status: 'expired'` e `expired_at`) | `tests/integration/support/melhor-envio-stub.ts:70-82`; `orders-label-provider.int.test.ts:81`; `orders-admin-label.int.test.ts:131-144`. M18 morto |
| Textos da página movidos para `format.ts` e testados | `984622b` | ✅ Os componentes usam as constantes e funções em vez de texto escrito à mão | `OrderListPage.tsx:135,164,180`; `OrderDetailPage.tsx:217,230-231,310-312,319`; testes em `format.test.ts:129-161`. N6a, N6b, N7 e N8 mortos |
| Renomear o teste "pagamento confirmado depois da leitura" | `e0967c3` | ✅ Agora se chama "PED-19/PED-27 … recusado pela regra do domínio" e afirma a mensagem | `orders-admin-actions.int.test.ts:175-183` |
| Link de etiqueta `''` tratado como sem etiqueta na guarda | `9f7151e` | ✅ `WITHOUT_LABEL` aceita `null` ou `''`, e `toRecord` passa `''` para `null` | `admin-order-repository.ts:48-50,52,95`; testes `orders-admin-repository.int.test.ts:212-226` e `orders-admin-label.int.test.ts:155-167`. N1, N2 e N5 mortos |
| `releaseLabel` só solta a própria trava | `3bb44be` | ✅ O `UPDATE` exige `melhor_envio_lock_at = lockedAt`, e o caso de uso passa o `now` da trava | `admin-order-repository.ts:184-186`; `generate-label.ts:73`; testes `orders-admin-repository.int.test.ts:228-237` e `generate-label.test.ts:247-259`. N3 e N4 mortos |
| PED-36 e PED-63 precisados na spec | `bb2ff9d` | ✅ PED-36 diz qual mensagem a perdedora recebe, e o teste aceita só a de PED-35 ou a da ação | `spec.md` PED-36 e PED-63; `orders-admin-actions.int.test.ts:222-246`. N9 morto |
| `@strapi/design-system` e `@strapi/icons` no `package.json` e nos locks | `5b3b315` | ✅ Só as duas linhas em cada um dos 3 arquivos, versão 2.0.1, igual à instalada | Ver "Dependências" abaixo |

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1–T19 | ✅ Done | Critérios marcados `[x]` em `tasks.md`. O cabeçalho do `tasks.md` ainda diz `**Status**: In Progress` (`tasks.md:12`). |

---

## Spec-Anchored Acceptance Criteria

Caminhos relativos a `backend/`. Abreviações: `read` = `tests/integration/orders-admin-read.int.test.ts`, `actions` = `tests/integration/orders-admin-actions.int.test.ts`, `label` = `tests/integration/orders-admin-label.int.test.ts`, `auto` = `tests/integration/orders-label-automatic.int.test.ts`, `provider` = `tests/integration/orders-label-provider.int.test.ts`, `repo` = `tests/integration/orders-admin-repository.int.test.ts`. Testes unitários pelo nome do arquivo em `src/`. As linhas foram conferidas no `HEAD` (`5b3b315`). Os arquivos que mudaram nesta rodada tiveram as linhas recontadas.

A spec decidiu que componentes React não têm teste automatizado (premissa "Teste da página React"). Para os ACs que dependem só do componente, o resultado é "Inspeção", que não conta como coberto por teste.

### P1: Ver e buscar os pedidos

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-01 | Item "Pedidos" no menu abre a lista | `src/admin/app.tsx:10-17` - `addMenuLink({ to: 'pedidos', intlLabel.defaultMessage: 'Pedidos', Component: import('./pages/orders') })`. Sem teste | Inspeção |
| PED-02 | Mais recente primeiro; só os 9 campos | `read:68-79` - ids `toEqual([newer.id, older.id])`, `data[0] toEqual({id, orderNumber, createdAt, customerName, customerEmail, total:186, paymentMethod:'card', status:'paid', needsReview:true})`; `repo:35-59` | ✅ PASS |
| PED-03 | Só o status pedido | `read:82-89`; `repo:62-70`; unit `list-orders.test.ts:19-21` (os 8 status) | ✅ PASS |
| PED-04 | 400 "Filtro de status inválido." | `read:91-96` - `status toBe(400)`, `error.message toBe('Filtro de status inválido.')` | ✅ PASS |
| PED-05 | Só `needsReview` verdadeiro | `read:98-105` - `toEqual([flagged.id])`; unit `list-orders.test.ts:34-36` | ✅ PASS |
| PED-06 | Número, nome ou e-mail, sem diferenciar caixa, `q` aparado | `read:107-115`; `repo:81-90` | ✅ PASS |
| PED-07 | `page` 1, `pageSize` 20 (máx. 100), `pagination` com 4 campos | `read:117-126` - `pagination toEqual({page:2, pageSize:2, pageCount:2, total:3})`; unit `list-orders.test.ts:50-51` (500 → 100) | ✅ PASS |
| PED-08 | Valor inválido usa o padrão | `read:128-134` - `?page=abc&pageSize=-5` → `{page:1, pageSize:20, …}`; unit `list-orders.test.ts:54-55` | ✅ PASS |
| PED-09 | Os 8 rótulos literais | `src/admin/pages/orders/format.test.ts:21-31` - `statusLabel(status) toBe(label)` para os 8 pares da spec | ✅ PASS |
| PED-10 | `R$ 1.234,56`; `dd/mm/aaaa hh:mm` em Brasília; "Pix"/"Cartão de crédito" | `format.test.ts:76,81` - `'R$ 1.234,56'`; `:87,91,95` - `'28/12/2026 09:05'`, virada do dia, `00:00`; `:60-61` | ✅ PASS |
| PED-11 | Selo "Precisa de revisão" na lista | Backend: `read:78` - `needsReview: true`. Texto: `format.test.ts:134-135` - `REVIEW_BADGE toBe('Precisa de revisão')`, usado em `OrderListPage.tsx:180` | ✅ PASS |

### P1: Ver o detalhe do pedido

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-12 | Todos os campos listados, com as ações | `read:166-180` - `data toEqual({… items, totals:{subtotal:200, couponCode:'BEMVINDA', couponDiscount:20, pixDiscount:9, shipping:15, total:186}, shipping:{service:'PAC', carrier:'Correios', deadlineDays:5, trackingCode:null, labelUrl:null}, review, actions:['generateLabel','ship']})`; unit `get-order-detail.test.ts:29-49` | ✅ PASS |
| PED-13 | Endereço em quatro linhas no formato da spec | `read:177` - `['Cliente Teste', 'Rua A, 1 - Apto 45', 'Centro - Sao Paulo/SP', 'CEP 01001-000']`; unit `shipping-address.test.ts:20,29-30,34` | ✅ PASS |
| PED-14 | 404 "Pedido não encontrado." | `read:183-189` - ids `999999`, `abc`, `0`; `actions:264-269` | ✅ PASS |
| PED-15 | Sem `publicToken`, CPF, telefone, id do checkout, id do carrinho | `read:191-203` - valores e nomes de campo ausentes da lista e do detalhe; unit `get-order-detail.test.ts:63-66` | ✅ PASS |
| PED-16 | Aviso com as notas, ou "Motivo não informado." | Backend: unit `get-order-detail.test.ts:74-79,85`. Texto: `format.test.ts:146-149` - `reviewReasonOf(nota) toBe(nota)`, `reviewReasonOf(null)` e `reviewReasonOf('  ')` `toBe('Motivo não informado.')`, usado em `OrderDetailPage.tsx:230-231` | ✅ PASS |
| PED-17 | Data e nome de quem revisou | unit `get-order-detail.test.ts:93`; HTTP `actions:194` - `review toMatchObject({needed:false, reviewedBy:'Beatriz Lira'})` | ✅ PASS |
| PED-18 | Botão só das ações permitidas | `src/admin/pages/orders/actions.test.ts:6-7,11`; ações do backend `get-order-detail.test.ts:101-103` | ✅ PASS |

### P1: Mudar o status do pedido

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-19 | Tabela de ações por status, pagamento, revisão e etiqueta | unit `src/modules/orders/domain/order-actions.test.ts:39-69`; `''` como sem etiqueta: `label:155-167` (`actions toContain('generateLabel')`, gera com uma compra), `repo:212-226` | ✅ PASS |
| PED-20 | `shipped` com o código aparado; 200 com o detalhe | `actions:52-61` | ✅ PASS |
| PED-21 | 400 "Informe o código de rastreio.", pedido igual | `actions:63-76` | ✅ PASS |
| PED-22 | 400 com a mensagem dos 64 caracteres; 64 aceito | `actions:67,73-74`, `actions:78-82`; unit `order-actions.test.ts:176-185` | ✅ PASS |
| PED-23 | 409 com a mensagem, pedido igual | `actions:84-95` (6 status) | ✅ PASS |
| PED-24 | `delivered` | `actions:99-107` | ✅ PASS |
| PED-25 | 409 com a mensagem, pedido igual | `actions:109-117` | ✅ PASS |
| PED-26 | `canceled`, `canceledAt` preenchido, estoque e cupom iguais | `actions:121-145` - `stocksOf toEqual([3,3])`, `couponUsage toBe(1)` | ✅ PASS |
| PED-27 | 409 com a mensagem do Asaas, pedido igual | `actions:147-155`; também `actions:175-183` (`pending_payment` com pagamento `paid` → mesma mensagem, ver spec-precision 2) | ✅ PASS |
| PED-28 | 409 "Este pedido já está cancelado." | `actions:157-164` | ✅ PASS |
| PED-29 | 409 "Este pedido já foi reembolsado." | `actions:166-173` | ✅ PASS |
| PED-30 | Texto do reembolso com pago, em preparação, enviado ou entregue | `format.test.ts:152-156` - `refundHintFor(s) toBe('Para cancelar um pedido pago, faça o reembolso no painel do Asaas. O pedido muda para Reembolsado sozinho.')` para os 4 status; `:158-160` - `toBeNull()` para os outros 4; usado em `OrderDetailPage.tsx:217,310-312` | ✅ PASS |
| PED-31 | Confirmação antes de cancelar, avisando do pagamento tardio | `actions.test.ts:26-32` - só "Cancelar pedido" tem `needsConfirmation`; `CANCEL_CONFIRMATION toContain('Se a cliente pagar depois, o pedido volta a ficar pago.')` | ✅ PASS |
| PED-32 | `needsReview` falso, `reviewedAt`, `reviewedBy` com nome e sobrenome ou e-mail | `actions:187-200` - `reviewedBy toBe('Beatriz Lira')`; `actions:202-208` - `toMatch(/^admin-.+@loja\.test$/)` | ✅ PASS |
| PED-33 | 409 "Este pedido não está marcado para revisão." | `actions:210-218` | ✅ PASS |

### P1: Ações seguras com duas abas abertas

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-34 | `UPDATE` condicional por status, mais pagamento no cancelamento e revisão | `repo:141-175`; guardas `order-actions.test.ts:142-165` | ✅ PASS |
| PED-35 | 409 "O pedido foi alterado enquanto você olhava. Recarregue a página e confira." | unit `change-order-status.test.ts:170-210` - `OrderChangedError` com a mensagem literal | ✅ PASS |
| PED-36 | Um 200, um 409, pedido no destino; perdedora com a mensagem de PED-35 ou a recusa da ação | `actions:222-235` - `[200, 409]`, `expect([CHANGED, refusal]).toContain(message)` com a recusa exata de cada ação da spec, status final = destino; `actions:237-246` (revisão, `needsReview` falso) | ✅ PASS |

### P1: Gerar a etiqueta sem comprar duas vezes

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-37 | Cria, compra, gera, imprime; grava carrinho e link; 200 com o link | `label:39-54` - `labelUrl toBe(LABEL_URL)`, `paths() toEqual(FULL_FLOW)`, banco com carrinho e link | ✅ PASS |
| PED-38 | Carrinho não pago: compra sem criar outro | `label:56-76` - `purchases() toBe(1)`, uma chamada a `/cart`; unit `generate-label.test.ts:90-97` | ✅ PASS |
| PED-39 | Pago e não gerado: sem compra | `label:91-99` - `paths() toEqual([consulta, generate, print])` | ✅ PASS |
| PED-40 | Gerado: só imprime | `label:101-107` | ✅ PASS |
| PED-41 | 404 na consulta: carrinho novo | `label:109-115`; `provider:89-91` | ✅ PASS |
| PED-42 | Cancelado **ou expirado**: 409 com a mensagem, sem compra | Cancelado: `label:117-129`. Expirado: `label:131-144` - `409`, mensagem exata, `purchases() toBe(0)`, `paths() toEqual(['/api/v2/me/orders/cart-expirado'])`, trava liberada; provedor `provider:81` (`expirado sem pagar` → `canceled: true`) | ✅ PASS |
| PED-43 | 409 "Este pedido já tem etiqueta." sem chamar o Melhor Envio | `label:146-153` - 409, `calls toEqual([])`; mensagem `generate-label.test.ts:165-170` | ✅ PASS |
| PED-44 | 409 com a mensagem, sem chamar o Melhor Envio | `label:169-174`; mensagem e 6 status `generate-label.test.ts:173-183` | ✅ PASS |
| PED-45 | Trava com menos de 5 min: 409 com a mensagem, sem chamar o Melhor Envio | `label:176-186` - mensagem exata, `calls toEqual([])`, trava intacta; `label:202-210` - `[200,409]`, `purchases() toBe(1)`; `repo:190-194` | ✅ PASS |
| PED-46 | Trava de 5 min ou mais: assume e gera | `label:188-193`; `repo:196-200` (exatamente 5 min aceita); `generate-label.test.ts:228-237` | ✅ PASS |
| PED-47 | Libera a trava no sucesso e no erro | `label:51,66,128,143,192,237` - `melhor_envio_lock_at` nulo; unit `generate-label.test.ts:239-245,261-267`; não solta a trava de outra geração: `repo:228-237`, `generate-label.test.ts:247-259` | ✅ PASS |
| PED-48 | 502 com a mensagem da criação | unit `generate-label.test.ts:271-279` - mensagem literal; 502 pelo mesmo `LabelFailedError`, visto via HTTP em `label:62,84` | ✅ PASS |
| PED-49 | 502 com a mensagem da consulta, sem compra | unit `generate-label.test.ts:281-289` - `stages() toEqual(['findCart'])`; `provider:93-97` | ✅ PASS |
| PED-50 | 502 com a mensagem da carteira; carrinho mantido | `label:78-89` | ✅ PASS |
| PED-51 | 502 com a mensagem de etiqueta já comprada; carrinho mantido | `label:56-66`; unit `generate-label.test.ts:301-309` | ✅ PASS |
| PED-52 | 422 com a mensagem, sem comprar | `label:212-225`, `label:227-238`; unit `generate-label.test.ts:190-213` | ✅ PASS |
| PED-53 | Automática pelo mesmo fluxo e trava | `auto:37-49`, `auto:51-57`, `auto:70-89` (automática falha, manual em seguida → `purchases() toBe(1)`); `tests/integration/payment-regression.int.test.ts:180-196` (PAY-37, intacto) | ✅ PASS |
| PED-54 | "Etiqueta gerada." com o link, ou o erro do backend | `actions.test.ts:40-47` - `'Etiqueta gerada.'`; erro por `errorMessageOf` (`format.test.ts:113-116`) | ✅ PASS |

### P1: Acesso só para admin

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-55 | Sem token válido: 401, nada alterado | `read:30-39`; `actions:250-255`; `label:240-246` | ✅ PASS |
| PED-56 | Sem leitura de Pedido: 403 na lista e no detalhe | `read:41-46`; positivo `read:48-53` | ✅ PASS |
| PED-57 | Sem edição de Pedido: 403 nas ações, nada alterado | `actions:257-262`; `label:244` | ✅ PASS |
| PED-58 | Menu só com leitura de Pedido | `src/admin/app.tsx:14` - `permissions: READ_ORDERS`. Sem teste | Inspeção |
| PED-59 | Log com id do pedido, ação e id da admin; sem dados da cliente | `actions:273-293` - linhas exatas; unit `change-order-status.test.ts:219-233` - `logger.allText()` sem nome, e-mail, CPF, telefone, rua e CEP; etiqueta: `label:265` | ✅ PASS (ver gap 2) |
| PED-60 | Log da falha com id, etapa e status HTTP; sem dados da cliente | `label:248-270` - linhas exatas de `createCart` e `purchase` com `HTTP 422`, e `expectNoPersonalData(logs.allText())` sobre todas as chamadas de `strapi.log` e `console`; agendador do pagamento `auto:91-110`; falha depois da compra `auto:70-80` | ✅ PASS |

### P2: Página acessível e clara

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-61 | `@strapi/design-system` e rótulo visível em filtro, busca e código | `OrderListPage.tsx:87,105` e `OrderDetailPage.tsx:136` (`Field.Label` de status, busca e código), componentes importados de `@strapi/design-system`; build ok. Sem teste | Inspeção |
| PED-62 | Erro do código ligado ao campo (`Field.Error`) | `OrderDetailPage.tsx:135-144` (`Field.Root error`, `Field.Error`), `:202` (400 do código volta para o campo). Sem teste | Inspeção |
| PED-63 | Notificação em português; no sucesso, o detalhe devolvido; no erro, o detalhe lido de novo | Mensagens: `actions.test.ts:40-47`. Comportamento: `OrderDetailPage.tsx:196-198` (sucesso usa `data.data`, sem nova leitura), `:204-205` (erro notifica e chama `load()`). Sem teste do componente | Inspeção (ver spec-precision 1) |
| PED-64 | "Algo deu errado. Tente de novo." sem mensagem | `format.test.ts:118-125` | ✅ PASS |

### Edge Cases

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-65 | `q` com mais de 100 caracteres: só os 100 primeiros | `read:136-142`; unit `list-orders.test.ts:46` | ✅ PASS |
| PED-66 | Lista vazia, `total` 0, `pageCount` 1; página mostra "Nenhum pedido encontrado." | `read:144-150` - `body toEqual({data:[], meta:{pagination:{page:1, pageSize:20, pageCount:1, total:0}}})`; `format.test.ts:130-131` - `EMPTY_LIST_MESSAGE toBe('Nenhum pedido encontrado.')`, usado em `OrderListPage.tsx:135` | ✅ PASS |
| PED-67 | Sem `customerName`: nome do destinatário, senão "—" | `read:152-156`; unit `list-orders.test.ts:113`; traço `format.test.ts:138-141` - `customerNameOf(null)` e `customerNameOf('   ')` `toBe('—')`, usado em `OrderListPage.tsx:164` | ✅ PASS |

**Status**: ✅ Todos os ACs com comportamento de backend ou lógica pura cobertos (62/67). 5 só por inspeção, como a spec decidiu. Nenhum gap.

### Spec-precision gaps

1. **PED-63 × PED-62.** PED-63 diz que, ao terminar uma ação com erro, a página notifica e lê o detalhe de novo. No 400 do código de rastreio, a página só devolve a mensagem para o campo (`OrderDetailPage.tsx:202`), sem notificação e sem nova leitura, o que atende PED-62. O comportamento é bom para a dona: o diálogo fica aberto com o erro no campo. Falta a spec abrir essa exceção em PED-63.
2. **Cancelar `pending_payment` com pagamento `paid`.** PED-19 recusa e PED-27 define a mensagem por status (`paid`…`delivered`). Para essa combinação a spec não diz a mensagem. O teste renomeado (`actions:175-183`) afirma a de PED-27, que faz sentido, mas não está escrita na spec.

---

## Dependências

O commit `5b3b315` acrescenta só duas linhas em cada um dos três arquivos. O diff `main..HEAD` deles tem 6 linhas `+` e 0 linhas `-`.

| Arquivo | Mudança | Versão instalada |
| ------- | ------- | ---------------- |
| `backend/package.json` | `dependencies` + `"@strapi/design-system": "2.0.1"`, `"@strapi/icons": "2.0.1"` | `backend/node_modules/@strapi/design-system/package.json` 2.0.1; `@strapi/icons` 2.0.1 |
| `backend/package-lock.json` | as mesmas duas linhas no pacote raiz (`packages[""]`) | entradas `node_modules/@strapi/design-system` e `node_modules/@strapi/icons` já existiam em 2.0.1, sem `dev`/`peer`, e não mudaram |
| `package-lock.json` (workspace) | as mesmas duas linhas em `packages["backend"]` | `backend/node_modules/@strapi/design-system` e `…/icons` já existiam em 2.0.1, sem mudança |

`react-router-dom`, importado pela página, já estava declarado (`backend/package.json`, `^6.0.0`, instalado 6.30.2). O `npm ls` não serve aqui: o `node_modules` da worktree é um link simbólico e o npm sobe até a raiz do workspace.

**Inconsistência**: a premissa "Dependências da página" da spec ainda diz que nenhuma dependência nova entra no `package.json`. O `design.md:285` já recomendava declarar a dependência. A spec precisa ser atualizada (gap 1).

---

## Discrimination Sensor

**Setup**:
- Worktree temporária: `git worktree add --detach …/scratchpad/ped-r2/wt HEAD` (`5b3b315`), com `backend/node_modules` ligado por link simbólico.
- Linha de base da árvore real, gravada antes de começar: `git status --porcelain` (` M backend/.strapi-updater.json`, `?? backend/node_modules`), `HEAD` e o `md5sum` de 196 arquivos versionados (`backend/src`, `backend/tests`, `.specs`, `package.json`, os dois locks e `.strapi-updater.json`).

**Execução**: o script `sensor_r2.py` (no scratchpad) fez, para cada mutante:
- aplicou a mudança por substituição exata, conferindo que o trecho aparecia uma vez só e que o `git diff` não ficava vazio;
- compilou com `tsc --noEmit` (`tsconfig.modules.json` ou `src/admin/tsconfig.json`): os 15 compilam, então quem mata são os testes;
- rodou a suíte unitária inteira e os arquivos de integração da coluna "Suite", com `flock` no banco;
- reverteu com `git checkout -- <arquivo>` e conferiu o md5.

### Rodada 2

| # | File:line | Description | Suite (integração) | Killed? (quem matou) |
| - | --------- | ----------- | ------------------ | -------------------- |
| M7a | `src/modules/orders/infrastructure/melhor-envio/label-provider.ts:38` | Reaplicado: `strapi.log.error('[melhorenvio] ' + mensagem do erro)`, com o corpo do Melhor Envio | label, auto | ✅ `label:248`, `auto:70`, `auto:91` |
| M18 | `label-provider.ts:75` | Reaplicado: ignora `expired_at` e o status `expired` | provider, label | ✅ `provider:81`, `label:131` |
| N1 | `src/modules/orders/infrastructure/strapi/admin-order-repository.ts:52` | Guarda da etiqueta volta a aceitar só `$null` (`''` conta como etiqueta) | repo, label, read | ✅ `repo:212`, `repo:219`, `label:155` |
| N2 | `admin-order-repository.ts:95` | `toRecord` devolve `''` como link (em vez de `null`) | repo, label, read | ✅ `repo:212`, `label:155` |
| N3 | `admin-order-repository.ts:185` | `releaseLabel` solta a trava sem conferir de quem é (`where: { id }`) | repo, label, auto | ✅ `repo:228` |
| N4 | `src/modules/orders/application/generate-label.ts:73` | Solta a trava com `clock.now()` em vez do `now` da trava | label, auto | ✅ 9 testes de integração (trava não é liberada); unit sobrevive porque o `FakeClock` é fixo |
| N5 | `admin-order-repository.ts:60` | `guardWhere` descarta as condições extras (a trava some do `claimLabel`) | repo, label, auto | ✅ `repo:182`, `repo:190`, `label:176`, `label:202`, `auto:51` |
| N6a | `src/admin/pages/orders/format.ts:40` | `PAID_STATUSES` sem `delivered` | — (unit) | ✅ `format.test.ts:52`, `:152` (delivered) |
| N6b | `format.ts:47` | `refundHintFor` devolve o texto para qualquer status | — (unit) | ✅ `format.test.ts:158` (4 status) |
| N7 | `format.ts:55` | `reviewReasonOf` sem `trim` (`reason ?? padrão`) | — (unit) | ✅ `format.test.ts:146` |
| N8 | `format.ts:51` | `customerNameOf` sem `trim` (`name ?? '—'`) | — (unit) | ✅ `format.test.ts:138` |
| N9 | `src/modules/orders/application/change-order-status.ts:51` | Perdedora do `UPDATE` condicional recebe "Este pedido já foi reembolsado." em vez da mensagem de PED-35 | actions | ✅ unit `change-order-status.test.ts` (3) e `actions:222`, `actions:237` (os 4 casos simultâneos) |
| N10a | `label-provider.ts:38` | `console.warn('[melhorenvio] falha', error)` com o erro original | label, auto | ✅ `label:248`, `auto:70`, `auto:91` |
| N10b | `label-provider.ts:58` | `strapi.log.warn('[melhorenvio] criando carrinho', { to: order.recipient })`, com o endereço no 2º argumento | label, auto | ✅ `label:248`, `auto:70`, `auto:91` |
| N11 | `change-order-status.ts:54` | `logger.warn('[auditoria] … ' + e-mail da cliente)` depois do log da ação | actions | ✅ só unit `change-order-status.test.ts:219`; a integração `actions:273` passa (ver gap 2) |

**Sensor depth**: P0 manual (integridade de pedido, dinheiro da carteira do Melhor Envio, LGPD). Os 13 mutantes novos cobrem o código e os testes mexidos nesta rodada: a guarda com `''`, a trava com dono, `refundHintFor`, `reviewReasonOf`, `customerNameOf`, a mensagem da aba perdedora e o helper de logs (vazamento por `console`, por argumento extra e por outro prefixo).

**Result**: 15/15 killed - PASS ✅

### Histórico da rodada 1 (`b215377`)

19 mutantes, 17 mortos. M1–M6, M7b, M8–M17 morreram. M7a (log com o corpo do Melhor Envio fora do prefixo) e M18 (ramo "expirou" do PED-42) sobreviveram e reprovaram a rodada. Os dois foram reaplicados no `HEAD` desta rodada e morreram. Os outros 17 tocam código que esta rodada não mudou, ou mudou só na assinatura (M15 usava `releaseLabel(record.id)`), e os testes que os mataram continuam lá e passando.

### Isolamento

- Os 15 arquivos mutados voltaram byte a byte (md5) depois de cada mutante. No fim, a worktree temporária só tinha `?? backend/node_modules`.
- O `npm run build` rodou nessa worktree. Depois o link do `node_modules` foi apagado, a worktree removida com `git worktree remove --force` e `git worktree prune`, e `git worktree list` não lista nenhuma `ped-r2`.
- Na árvore real, o `git status --porcelain` ficou igual à linha de base (`diff` vazio), o `md5sum -c` dos 196 arquivos passou e o `HEAD` continua `5b3b315`.
- Nenhum `git stash` foi usado.

---

## Code Quality

| Principle | Status |
| --------- | ------ |
| Minimum code | ✅ As correções são pequenas: `nonEmpty` e `WITHOUT_LABEL` no repositório, `lockedAt` no `releaseLabel`, quatro funções puras em `format.ts` |
| Surgical changes | ✅ Os 20 arquivos da rodada são os das correções. `guardWhere` passou a montar `$and` para caber a condição da trava sem sobrescrever o `$or` da guarda da etiqueta, mudança necessária |
| No scope creep | ✅ |
| Matches patterns | ✅ Helper de testes em `tests/integration/support/`, como os outros; fake em memória espelha a regra do dono da trava (`fakes.ts:167-170`) |
| Spec-anchored outcome check | ✅ Mensagens e status batem com a spec. PED-36 afirma a mensagem exata de cada ação |
| Per-layer Coverage Expectation | ✅ Domínio e aplicação 1:1; rotas com sucesso, recusa, 401/403 e concorrência; textos da página em teste unitário |
| Every test maps to a spec requirement | ✅ Exceção que já existia: o caso "marca antiga gerando" (`label:195`) mapeia uma premissa da spec |
| Documented guidelines followed | ✅ `.specs/STATE.md` (AD-005/AD-006), `backend/vitest*.config.ts` |

Observações não bloqueantes:
- `releaseLabel` compara `melhor_envio_lock_at = lockedAt` por igualdade. Isso funciona porque o Postgres guarda os milissegundos do `Date` gravado pelo `claimLabel`; a integração prova isso (N4 morre porque a trava não é liberada com outro instante). Um banco que trunque para segundos quebraria a liberação, e aí a trava só cairia pelos 5 minutos.
- `text()` trata `'   '` como vazio e `nonEmpty()` não. Um link só com espaços conta como etiqueta tanto na leitura quanto na guarda, então as duas camadas concordam. A divergência da rodada 1 sumiu.

---

## Edge Cases

- [x] PED-65: busca limitada a 100 caracteres
- [x] PED-66: lista vazia com `total` 0 e `pageCount` 1; texto da página em teste unitário
- [x] PED-67: nome do destinatário, senão "—"; traço em teste unitário

---

## Gate Check

| Command (em `backend/`, árvore real no `HEAD` `5b3b315`) | Exit | Saída |
| -------------------------------------------------------- | ---- | ----- |
| `npm run typecheck` (projeto, módulos e admin) | 0 | ok |
| `npm run test:unit` | 0 | 23 files, 449 passed, 0 failed, 0 skipped |
| `flock <lock> npm run test:integration` | 0 | 16 files, 214 passed, 0 failed, 0 skipped (80 s) |
| `npm run build` (na worktree temporária do `HEAD`) | 0 | admin panel construído |

- **Test count before feature** (`main` = `a30c833`, medido na rodada 1): unit 215, integração 92
- **Test count after feature**: unit 449, integração 214
- **Delta**: +234 unit, +122 integração. Desde a rodada 1: +13 unit (12 em `format.test.ts`, 1 em `generate-label.test.ts`) e +7 integração (2 em `label`, 3 em `repo`, 1 em `auto`, 1 em `provider`)
- **Testes alterados nesta rodada**: o teste PED-60 de `label` foi reescrito e ficou mais forte: duas etapas com falha e todas as chamadas de log conferidas. O teste de `actions:175` foi renomeado e ganhou a asserção da mensagem. Os testes simultâneos de `actions:222-246` trocaram a lista de 4 mensagens aceitas pela mensagem exata de cada ação, e a revisão simultânea ganhou asserções. `provider:109` passou a incluir `expired: false` no estado do stub. Nenhuma asserção foi removida ou enfraquecida.
- **Skipped tests**: nenhum
- **Failures**: nenhuma

---

## Gaps (não bloqueantes, ranqueados)

1. **Premissa da spec desatualizada (Minor, documentação).** A linha "Dependências da página" das Assumptions de `.specs/features/pedidos-admin/spec.md` ainda diz "nenhuma dependência nova no `package.json`", mas o `5b3b315` declarou `@strapi/design-system` e `@strapi/icons` 2.0.1. Fix: trocar a premissa para "declaradas no `backend/package.json` na versão que o `@strapi/strapi` instala (2.0.1)".
2. **Teste HTTP do log das ações ainda filtra pelo prefixo (Minor, LGPD).** `actions:281-288` só procura dado pessoal nas linhas com `[pedidos-admin]` do `app.log.info`. N11 (log `warn` com outro prefixo e o e-mail da cliente) passa nessa integração e só morre no unit `change-order-status.test.ts:219-233`, que olha o `FakeLogger` inteiro. Fix: usar `captureLogs`/`expectNoPersonalData` de `tests/integration/support/logs.ts` também em `actions:273-293`.
3. **PED-63 não abre exceção para o 400 do código de rastreio (Minor, spec-precision 1).** Fix: acrescentar a PED-63 "exceto a recusa do código de rastreio, que fica no campo (PED-62)".
4. **Mensagem de `pending_payment` com pagamento `paid` não está na spec (Cosmetic, spec-precision 2).** Fix: estender PED-27 a "status `pending_payment` ou `payment_failed` com pagamento `paid`".
5. **Cabeçalho do `tasks.md` (Cosmetic).** `tasks.md:12` ainda diz `**Status**: In Progress` com as 19 tarefas concluídas.

---

## Requirement Traceability Update

Não aplicado nesta rodada: este commit leva só o `validation.md`. Com o veredito PASS, as 67 linhas podem ir de `Implementing` para `✅ Verified`. PED-01, PED-58, PED-61, PED-62 e PED-63 foram verificadas por inspeção e build, como a spec decidiu.

| Requirement | Previous Status | New Status |
| ----------- | --------------- | ---------- |
| PED-01 a PED-67 | Implementing (PED-42 e PED-60: ❌ Needs Fix na rodada 1) | ✅ Verified |

---

## Lições candidatas

Não gravadas em `.specs/lessons.json`: ficam para a orquestradora decidir.

1. **Correção de um teste fraco deve varrer os testes irmãos com o mesmo padrão.** O filtro por prefixo foi corrigido no log da etiqueta, mas o teste HTTP do log das ações continuou igual (N11 passa nele).
2. **Premissa da spec que o código contraria deve mudar no mesmo commit.** A dependência entrou no `package.json` e a premissa "nenhuma dependência nova" ficou na spec.
3. **Para soltar só a própria trava, o teste precisa de um relógio que ande.** Com o `FakeClock` fixo, o unit não distingue `now` de `clock.now()` (N4); quem pega a diferença é a integração com relógio real.

---

## Summary

**Overall**: ✅ Ready

**Spec-anchored check**: 62/67 ACs batem com a spec por teste; 5 por inspeção e build, como a spec decidiu; 0 gaps; 2 spec-precision gaps menores
**Sensor**: 15/15 mortos nesta rodada (M7a e M18 reaplicados, mais 13 novos)
**Gate**: 663 passed (449 unit + 214 integração), 0 failed, 0 skipped; typecheck e build ok

**What works**:
- tudo o que a rodada 1 aprovou, sem regressão;
- log da etiqueta sem dado pessoal em qualquer nível, em qualquer argumento e no `console`, nos fluxos manual e automático;
- carrinho expirado no Melhor Envio recusado sem compra;
- link vazio tratado como sem etiqueta na leitura e na guarda;
- a trava só é solta por quem a pegou;
- os textos dos ACs da página estão em teste unitário;
- PED-36 afirma a mensagem exata da aba perdedora.

**Issues found**: os 5 gaps não bloqueantes acima.

**Next steps**: atualizar a premissa da spec (gap 1) e, se quiser, os gaps 2 a 5 num commit de acabamento. Depois disso, a feature está pronta para merge.
