# Gestão de pedidos no admin do Strapi — Relatório de validação (rodada 1)

## Validation: pedidos-admin (rodada 1) - FAIL ❌

**Date**: 2026-12-28
**Spec**: `.specs/features/pedidos-admin/spec.md`
**Diff range**: `main..feat/pedidos-admin` = `a30c833..b215377` (20 commits, 51 arquivos, +6605 −88)
**Verifier**: independent sub-agent (author ≠ verifier), rodada 1 de 3

O backend está correto e bem testado: transições, `UPDATE` condicional, trava e retomada da etiqueta, autenticação e respostas sem dado sensível resistiram a 17 dos 19 mutantes. Dois mutantes sobreviveram, e pela regra do sensor isso reprova a rodada:

- **M7a**: um `strapi.log.error` novo com o corpo da resposta do Melhor Envio (que no teste traz CPF e nome) passa, porque o teste do PED-60 só olha as linhas com o prefixo `[pedidos-admin]`.
- **M18**: o ramo "expirou" do PED-42 não tem teste em camada nenhuma. O stub do Melhor Envio sempre devolve `expired_at: null`.

As duas correções são só em testes. O código de produção não precisa mudar para fechar a rodada.

Resultado:
- **ACs**: 55/67 cobertos por teste com o resultado da spec; 6 com a parte de backend coberta e o texto da página só por inspeção; 4 só por inspeção e build (decisão da spec); 2 com gap (PED-42, PED-60).
- **Gates**: typecheck ok; unit 436 passed; integração 207 passed; `npm run build` ok.
- **Sensor**: 19 mutantes, 17 mortos, 2 sobreviventes (M7a, M18).

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1–T19 | ✅ Done | Todas com os critérios marcados `[x]` em `tasks.md`. O cabeçalho do `tasks.md` ainda diz `**Status**: In Progress`. |

---

## Spec-Anchored Acceptance Criteria

Evidência é `arquivo:linha` + asserção. Caminhos relativos a `backend/`. Abreviações: `read` = `tests/integration/orders-admin-read.int.test.ts`, `actions` = `tests/integration/orders-admin-actions.int.test.ts`, `label` = `tests/integration/orders-admin-label.int.test.ts`, `auto` = `tests/integration/orders-label-automatic.int.test.ts`, `provider` = `tests/integration/orders-label-provider.int.test.ts`, `repo` = `tests/integration/orders-admin-repository.int.test.ts`. Testes unitários pelo nome do arquivo em `src/`.

Componentes React não têm teste automatizado: a spec decidiu (premissa "Teste da página React", confirmada) que só a lógica pura da página tem teste unitário e que os componentes passam pelo build e por verificação manual. Para esses ACs a coluna cita o código e o resultado é "Inspeção", que não conta como coberto por teste.

### P1: Ver e buscar os pedidos

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-01 | Item "Pedidos" no menu abre a lista | `src/admin/app.tsx:10-16` - `addMenuLink({ to: 'pedidos', intlLabel.defaultMessage: 'Pedidos', Component: import('./pages/orders') })`; `src/admin/pages/orders/index.tsx:10-11`. Sem teste | Inspeção |
| PED-02 | Mais recente primeiro; só os 9 campos | `read:68-79` - ids `toEqual([newer.id, older.id])`, `data[0] toEqual({id, orderNumber, createdAt, customerName, customerEmail, total:186, paymentMethod:'card', status:'paid', needsReview:true})`; `repo:47-59`; unit `list-orders.test.ts:66-67` | ✅ PASS |
| PED-03 | Só o status pedido | `read:82-89` - `toEqual([delivered.id])`; `repo:62-70`; unit `list-orders.test.ts:19-21` (os 8 status) | ✅ PASS |
| PED-04 | 400 "Filtro de status inválido." | `read:91-96` - `status toBe(400)`, `error.message toBe('Filtro de status inválido.')`; unit `list-orders.test.ts:30,117-118` | ✅ PASS |
| PED-05 | Só `needsReview` verdadeiro | `read:98-105` - `toEqual([flagged.id])`; unit `list-orders.test.ts:34-36` (`'false'` e `'1'` não filtram) | ✅ PASS |
| PED-06 | Número, nome ou e-mail, sem caixa, `q` aparado | `read:107-115` - `?q=joana`, `?q=LU.MENDES`, `?q=%20xyz789%20` cada um `toEqual([id])`; `repo:81-90` | ✅ PASS |
| PED-07 | `page` 1, `pageSize` 20, máx. 100; `pagination` com 4 campos | `read:117-126` - `pagination toEqual({page:2, pageSize:2, pageCount:2, total:3})`; unit `list-orders.test.ts:16,50-51` (`pageSize:'500'` → 100), `:97` | ✅ PASS |
| PED-08 | Valor inválido usa o padrão | `read:128-134` - `?page=abc&pageSize=-5` → `{page:1, pageSize:20, ...}`; unit `list-orders.test.ts:54-55` (`'0'`, `'-1'`, `'1.5'`, `'abc'`, `''`) | ✅ PASS |
| PED-09 | 8 rótulos literais | `src/admin/pages/orders/format.test.ts:16-27` - `statusLabel(status) toBe(label)` para os 8 pares da spec | ✅ PASS |
| PED-10 | `R$ 1.234,56`; `dd/mm/aaaa hh:mm` em Brasília; "Pix"/"Cartão de crédito" | `format.test.ts:71,76` - `1234.56 → 'R$ 1.234,56'`; `:82,86,90` - `'28/12/2026 09:05'`, virada de dia, `00:00`; `:55-56` | ✅ PASS |
| PED-11 | Selo "Precisa de revisão" na lista | Backend: `read:79` - `needsReview: true` no item. Texto: `src/admin/pages/orders/OrderListPage.tsx:177`, sem teste | ⚠️ Parcial |

### P1: Ver o detalhe do pedido

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-12 | Todos os campos listados, com as ações | `read:160-181` - `data toEqual({... items:[{productName:'Anel Lua', variantDescription:'Prata / 16', quantity:2, unitPrice:100, lineTotal:200}], totals:{subtotal:200, couponCode:'BEMVINDA', couponDiscount:20, pixDiscount:9, shipping:15, total:186}, shipping:{service:'PAC', carrier:'Correios', deadlineDays:5, ...}, actions:['generateLabel','ship']})`; unit `get-order-detail.test.ts:29-49` | ✅ PASS |
| PED-13 | Quatro linhas no formato da spec | `read:177` - `addressLines toEqual(['Cliente Teste', 'Rua A, 1 - Apto 45', 'Centro - Sao Paulo/SP', 'CEP 01001-000'])`; unit `shipping-address.test.ts:20,29-30,34` | ✅ PASS |
| PED-14 | 404 "Pedido não encontrado." (inexistente ou id inválido) | `read:183-189` - ids `999999`, `abc`, `0` → `status toBe(404)`, mensagem exata; `actions:262-267` (ação) | ✅ PASS |
| PED-15 | Sem `publicToken`, CPF, telefone, id do checkout, id do carrinho | `read:191-203` - valores e nomes de campo ausentes da lista e do detalhe (`not.toContain`, `not.toMatch(/publicToken\|paymentCheckoutId\|melhor_envio_cart_id\|"cpf"\|"phone"/)`); unit `get-order-detail.test.ts:63-66` | ✅ PASS |
| PED-16 | Aviso com as notas, ou "Motivo não informado." | Backend: unit `get-order-detail.test.ts:74-79,85` - `reason` = notas; notas vazias → `null`. Texto do aviso e o fallback: `OrderDetailPage.tsx:228-229`, sem teste | ⚠️ Parcial |
| PED-17 | Data e nome de quem revisou | unit `get-order-detail.test.ts:93` - `review toMatchObject({reviewedAt:'2026-12-02T09:00:00.000Z', reviewedBy:'Beatriz Lira'})`; HTTP `actions:193` | ✅ PASS |
| PED-18 | Botão só das ações permitidas | `src/admin/pages/orders/actions.test.ts:6-7,11` - só gera botão para as ações recebidas, ignora desconhecidas; ações do backend `get-order-detail.test.ts:101-103`; uso em `OrderDetailPage.tsx:215` | ✅ PASS |

### P1: Mudar o status do pedido

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-19 | Tabela de ações por status/pagamento/revisão/etiqueta | unit `src/modules/orders/domain/order-actions.test.ts:39-50` (8 status), `:52-58` (com etiqueta), `:60-64` (revisão), `:66-69` (cancelar exige `unpaid`/`failed`) | ✅ PASS |
| PED-20 | `shipped` + código aparado; 200 com detalhe | `actions:52-61` - `status toBe(200)`, `data toMatchObject({status:'shipped', shipping:{trackingCode:'BR123456789BR'}})`, linha no banco igual | ✅ PASS |
| PED-21 | 400 "Informe o código de rastreio.", pedido igual | `actions:63-76` - sem código, só espaços, número → 400 com a mensagem, `expectUnchanged` | ✅ PASS |
| PED-22 | 400 com a mensagem de 64 caracteres; 64 aceito | `actions:67,73-74` (65 → 400), `actions:78-82` (64 → 200); unit `order-actions.test.ts:176-185` | ✅ PASS |
| PED-23 | 409 com a mensagem, pedido igual | `actions:84-95` - 6 status → `409`, mensagem exata, `expectUnchanged` | ✅ PASS |
| PED-24 | `delivered` | `actions:99-107` - `data toMatchObject({status:'delivered', actions:[]})`, banco `delivered` | ✅ PASS |
| PED-25 | 409 com a mensagem, pedido igual | `actions:109-117` | ✅ PASS |
| PED-26 | `canceled`, `canceledAt` preenchido, estoque e cupom iguais | `actions:121-145` - `status 'canceled'`, `canceledAt` ≥ início, `stocksOf toEqual([3,3])`, `couponUsage toBe(1)`; unit `change-order-status.test.ts:97-102` (data do relógio) | ✅ PASS |
| PED-27 | 409 com a mensagem do Asaas, pedido igual | `actions:147-155` - `paid`, `processing`, `shipped`, `delivered` | ✅ PASS |
| PED-28 | 409 "Este pedido já está cancelado." | `actions:157-164` | ✅ PASS |
| PED-29 | 409 "Este pedido já foi reembolsado." | `actions:166-173` | ✅ PASS |
| PED-30 | Texto do reembolso para pago/em preparação/enviado/entregue | Condição: `format.test.ts:47-50` - `isPaidStatus` verdadeiro só nos 4 status. Texto: `OrderDetailPage.tsx:44,308-311`, sem teste | ⚠️ Parcial |
| PED-31 | Confirmação antes de cancelar, avisando do pagamento tardio | `actions.test.ts:26-32` - só "Cancelar pedido" tem `needsConfirmation`, `CANCEL_CONFIRMATION toContain('Se a cliente pagar depois, o pedido volta a ficar pago.')`; diálogo em `OrderDetailPage.tsx:269-289` | ✅ PASS |
| PED-32 | `needsReview` falso, `reviewedAt`, `reviewedBy` = nome e sobrenome ou e-mail | `actions:186-199` - `reviewedBy toBe('Beatriz Lira')`; `actions:201-207` - sem nome → `toMatch(/^admin-.+@loja\.test$/)`; unit `change-order-status.test.ts:136-142`, `:156-166` | ✅ PASS |
| PED-33 | 409 "Este pedido não está marcado para revisão." | `actions:209-217` | ✅ PASS |

### P1: Ações seguras com duas abas abertas

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-34 | `UPDATE` condicional por status (+ pagamento no cancelamento, + revisão) | `repo:141-175` - guarda bate → `true`; status mudou → `false` e banco igual; cancelamento com `paymentStatus:'paid'` → `false`; revisão repetida → `false` e `reviewedBy` da primeira; guardas `order-actions.test.ts:142-165` | ✅ PASS |
| PED-35 | 409 "O pedido foi alterado enquanto você olhava. Recarregue a página e confira." | unit `change-order-status.test.ts:170-190` - mudança entre leitura e gravação → `OrderChangedError`, mensagem literal; `:192-210` (pagamento, revisão); mapeamento 409 em `admin-routes.ts:66-76` | ✅ PASS |
| PED-36 | Um 200, um 409, pedido no destino | `actions:221-236` - `ship`, `deliver`, `cancel` simultâneos → `[200, 409]`, status final = destino; `actions:238-244` (revisão) | ✅ PASS (ver spec-precision gap 1) |

### P1: Gerar a etiqueta sem comprar duas vezes

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-37 | Cria, compra, gera, imprime; grava carrinho e link; 200 com o link | `label:38-53` - `labelUrl toBe(LABEL_URL)`, `paths() toEqual(FULL_FLOW)`, banco `{melhor_envio_cart_id:'cart-test-uuid-1', melhor_envio_label_url: LABEL_URL}` | ✅ PASS |
| PED-38 | Carrinho não pago: compra, gera, imprime, sem novo carrinho | `label:55-75` - nova tentativa: `purchases() toBe(1)`, uma chamada a `/cart`; unit `generate-label.test.ts:96-97` | ✅ PASS |
| PED-39 | Pago e não gerado: sem compra | `label:90-98` - `paths() toEqual(['/api/v2/me/orders/cart-pago', '/shipment/generate', '/shipment/print'])` | ✅ PASS |
| PED-40 | Gerado: só imprime | `label:100-106` - `paths() toEqual(['/api/v2/me/orders/cart-gerado', '/shipment/print'])` | ✅ PASS |
| PED-41 | 404 na consulta: carrinho novo | `label:108-114` - consulta + fluxo completo, carrinho novo gravado; `src/services/melhorEnvio.test.ts:53` | ✅ PASS |
| PED-42 | Cancelado **ou expirado**: 409 com a mensagem, sem compra | Cancelado: `label:116-128` - 409, mensagem exata, `purchases() toBe(0)`. **Expirado: nenhum teste.** O stub devolve sempre `expired_at: null` (`tests/integration/support/melhor-envio-stub.ts:73`) e o mapeamento `label-provider.ts:75` não é exercitado. M18 sobreviveu | ❌ GAP |
| PED-43 | 409 "Este pedido já tem etiqueta." sem chamar o Melhor Envio | `label:130-137` - 409, `calls toEqual([])`; mensagem `generate-label.test.ts:168` | ✅ PASS |
| PED-44 | 409 com a mensagem, sem chamar o Melhor Envio | `label:139-144`; mensagem e 6 status `generate-label.test.ts:173-183` | ✅ PASS |
| PED-45 | Trava com menos de 5 min: 409 com a mensagem, sem chamar o Melhor Envio | `label:146-156` - 409, mensagem exata, `calls toEqual([])`, trava intacta; `label:172-180` - duas gerações → `[200,409]`, `purchases() toBe(1)`; fronteira `repo:190-194` (11:55:01 recusada) | ✅ PASS |
| PED-46 | Trava de 5 min ou mais: assume e gera | `label:158-163`; fronteira `repo:196-200` (exatamente 11:55:00 aceita); `generate-label.test.ts:233-235` | ✅ PASS |
| PED-47 | Libera a trava no sucesso e no erro | `label:50,65,127,207` - `melhor_envio_lock_at` nulo depois de sucesso, falha, cancelado e 422; unit `generate-label.test.ts:247-253` (4 etapas) | ✅ PASS |
| PED-48 | 502 com a mensagem de criação | unit `generate-label.test.ts:257-264` - mensagem literal; 502 vem do mesmo `LabelFailedError` → `badGateway` (`admin-routes.ts:78`), visto via HTTP em `label:61,83` | ✅ PASS |
| PED-49 | 502 com a mensagem de consulta, sem compra | unit `generate-label.test.ts:267-275` - mensagem literal, `stages() toEqual(['findCart'])`; `provider:92-95` (`httpStatus: 500`) | ✅ PASS |
| PED-50 | 502 com a mensagem da carteira; carrinho mantido | `label:77-88` - 502, mensagem exata, `melhor_envio_cart_id toBe('cart-test-uuid-1')` | ✅ PASS |
| PED-51 | 502 com a mensagem de etiqueta já comprada; carrinho mantido | `label:55-65` - 502, mensagem exata, carrinho gravado; unit `generate-label.test.ts:287-295` (`generate` e `print`) | ✅ PASS |
| PED-52 | 422 com a mensagem, sem comprar | `label:182-195` - sem serviço/endereço → 422, mensagem exata, `calls toEqual([])`; `label:197-208` - produto sem peso → 422; unit `generate-label.test.ts:190-213` (sem itens, item sem produto) | ✅ PASS |
| PED-53 | Automática pelo mesmo fluxo e trava | `auto:34-46` (gera e registra "automática"), `auto:48-54` (trava ocupada → sem chamada), `auto:66-79` (automática falha + manual → `purchases() toBe(1)`); pagamento real → etiqueta: `tests/integration/payment-regression.int.test.ts:180-196` (PAY-37, intacto) | ✅ PASS |
| PED-54 | "Etiqueta gerada." com o link, ou o erro do backend | `actions.test.ts:40-47` - `successMessage` de `generateLabel` = `'Etiqueta gerada.'`; erro via `errorMessageOf` (`format.test.ts:108-111`); link em `OrderDetailPage.tsx:238-249` | ✅ PASS |

### P1: Acesso só para admin

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-55 | Sem token válido: 401, nada alterado | `read:30-39` (lista, detalhe, token inválido); `actions:248-253` (4 ações, `expectUnchanged`); `label:210-215` (etiqueta, sem chamada ao Melhor Envio) | ✅ PASS |
| PED-56 | Sem leitura de Pedido: 403 na lista e no detalhe | `read:41-46` - `status toBe(403)` nas duas; positivo `read:48-53` | ✅ PASS |
| PED-57 | Sem edição de Pedido: 403 nas ações, nada alterado | `actions:255-260` - leitora → 403 e `expectUnchanged`; `label:214` | ✅ PASS |
| PED-58 | Menu só com leitura de Pedido | `src/admin/app.tsx:14` - `permissions: READ_ORDERS`; `src/admin/pages/orders/permissions.ts:7-9`. Sem teste | Inspeção |
| PED-59 | Log com id do pedido, ação e id da admin; sem dados da cliente | `actions:271-291` - linhas `toEqual([... 'ship por admin <id>', ... 'markReviewed por admin <id>'])`, sem nome, CPF, telefone, rua, e-mail; `label:231`; unit `change-order-status.test.ts:225-232` | ✅ PASS |
| PED-60 | Log da falha com id, etapa e status HTTP; sem dados da cliente | `label:218-240` - linha exata `'... falhou na etapa createCart (Melhor Envio HTTP 422)'`. Mas a ausência de dados pessoais só é conferida nas linhas filtradas por `[pedidos-admin]` (`label:228-229`). M7a, que loga o corpo do Melhor Envio com outro prefixo, sobreviveu | ❌ GAP (asserção não discrimina) |

### P2: Página acessível e clara

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-61 | `@strapi/design-system`, rótulo visível em filtro, busca e código | `OrderListPage.tsx:84,102`; `OrderDetailPage.tsx:135`. Sem teste | Inspeção |
| PED-62 | Erro do código ligado ao campo (`Field.Error`) | `OrderDetailPage.tsx:134-143` (`Field.Root error`, `Field.Error`), `:201` (400 volta para o campo). Sem teste | Inspeção |
| PED-63 | Notificação em português e detalhe recarregado | Mensagens: `actions.test.ts:40-47`. Notificação e recarga: `OrderDetailPage.tsx:195-205` (sucesso usa o detalhe da resposta, erro faz `load()`), sem teste | ⚠️ Parcial |
| PED-64 | "Algo deu errado. Tente de novo." sem mensagem | `format.test.ts:113-121` - sem resposta, sem mensagem, mensagem vazia, nulo → `FALLBACK_ERROR toBe('Algo deu errado. Tente de novo.')` | ✅ PASS |

### Edge Cases

| AC | Spec-defined outcome | `file:line` + assertion | Result |
| -- | -------------------- | ----------------------- | ------ |
| PED-65 | `q` > 100: só os 100 primeiros | `read:136-142` - nome com 100 `a` achado por `a×100 + 'b'`; unit `list-orders.test.ts:46` | ✅ PASS |
| PED-66 | Lista vazia, `total` 0, `pageCount` 1; página mostra "Nenhum pedido encontrado." | Backend: `read:144-150` - `body toEqual({data:[], meta:{pagination:{page:1, pageSize:20, pageCount:1, total:0}}})`. Texto: `OrderListPage.tsx:132`, sem teste | ⚠️ Parcial |
| PED-67 | Sem `customerName`: nome do destinatário, senão "—" | Backend: `read:152-156`; unit `list-orders.test.ts:113` (`['Maria Silva', null]`). Traço: `OrderListPage.tsx:161`, sem teste | ⚠️ Parcial |

**Status**: ❌ Gaps presentes (PED-42 expirado, PED-60). ⚠️ 6 ACs com o texto da página só por inspeção. 4 ACs só por inspeção, por decisão da spec.

### Spec-precision gaps

1. **PED-36** não diz qual mensagem a requisição perdedora recebe. Se ela ler o pedido depois da gravação da outra, cai na regra do domínio ("Só dá para marcar como entregue…"), não na de PED-35. O teste aceita qualquer uma de 4 mensagens (`actions:232-234`). O comportamento é bom; a spec deveria aceitar as duas explicitamente.
2. **PED-63** diz "recarregar o detalhe". No sucesso a página usa o detalhe devolvido pela ação, sem novo `GET` (`OrderDetailPage.tsx:195`); só no erro faz `load()`. O efeito para a dona é o mesmo, mas o texto da spec admite as duas leituras.
3. **Ponto de risco (a) do pedido de validação × PED-17.** O pedido de validação diz que `reviewedBy` nunca sai nas respostas. A spec (PED-17) exige que o detalhe traga o nome de quem revisou, e ele sai em `review.reviewedBy` (`get-order-detail.ts:77`; afirmado em `actions:193`). O schema marca o campo `private: true`, o que o esconde da API pública do Content Manager, não da rota de admin. Vale a spec: não é defeito, mas a premissa do pedido está errada.

---

## Pontos de risco conferidos

| Ponto | Conclusão | Evidência |
| ----- | --------- | --------- |
| (a) `publicToken`, `reviewedBy`, `melhor_envio_lock_at` fora das respostas | `publicToken` e `melhor_envio_lock_at` nunca saem: `toOrderDetail` monta o detalhe campo a campo (`get-order-detail.ts:41-86`) e `toRecord` nem lê a trava (`admin-order-repository.ts:57-97`). `publicToken` tem asserção de ausência (`read:191-203`); a trava não tem, mas não há caminho para ela sair. `reviewedBy` sai de propósito (PED-17, ver spec-precision gap 3) | M11 (vazar `cartId` no detalhe) morto por `get-order-detail.test.ts:57` e `read:191` |
| (b) 401/403; admin sem update não age | 401 nas 7 rotas, 403 de leitura e de edição testados, pedido inalterado. A página esconde os botões sem `canUpdate` (`OrderDetailPage.tsx:215`) | M9 (ações com política de leitura) e M10 (etiqueta com política de leitura) mortos |
| (c) `UPDATE` condicional de verdade | `updateMany` com a guarda no `where` (`admin-order-repository.ts:48-55,158`); concorrência testada em Postgres real | M2, M3, M17 mortos |
| (d) Cancelar só pedido não pago | Guarda por status e por pagamento (`order-actions.ts:41`), checada no domínio e no `UPDATE` | M1 morto; M2 morto por `repo:159-164` |
| (e) Etiqueta nunca comprada duas vezes, manual e automática | Trava atômica (`admin-order-repository.ts:162-166`) + consulta do estado no Melhor Envio antes de comprar (`generate-label.ts:88-90`); automática usa o mesmo caso de uso (`shipping.ts:111-118`) | M4, M5, M6, M12a, M12b, M15, M16 mortos. Sobrou o ramo "expirado" (M18) |
| (f) Sem dado pessoal nem corpo do Melhor Envio nos logs | O código atual está limpo: `LabelProviderError` descarta o corpo (`label-provider.ts:29-32`) e as mensagens logadas têm só id, etapa e status. **O teste não protege contra regressão fora do prefixo** | M7b e M8 mortos; **M7a sobreviveu** |
| (g) Pagamento continua agendando a etiqueta | `payment-regression.int.test.ts:180-196` (PAY-37, arquivo intacto) e `checkout-write-adapters.int.test.ts:122-160` verdes. O segundo ganhou 4 linhas (`:150-152`) que põem o pedido como pago antes de agendar, porque o fluxo novo recusa pedido não pago; no webhook real o `schedule` só roda depois da transição para `paid` (`handle-payment-notice.ts:103`) | M12a morto pelos dois testes PAY-37 |

---

## Discrimination Sensor

**Setup**:
- Worktree temporária `git worktree add --detach /tmp/claude-1000/s/752083685494/scratchpad/ped-sensor HEAD` (`b215377`), com `backend/node_modules` ligado por symlink.
- Antes de começar: `git status --porcelain` da árvore real gravado (` M backend/.strapi-updater.json`, `?? backend/node_modules`) e `md5sum` dos 9 arquivos mutados mais o `.strapi-updater.json`.

**Execução**: um script (`ped_sensor.py`, no scratchpad) aplicou cada mutante por substituição exata.
- Conferiu que o trecho aparecia uma vez só e que o `git diff` da worktree não estava vazio.
- Compilou com `tsc --noEmit -p tsconfig.modules.json`: os 19 compilam (exit 0), então quem mata são os testes.
- Rodou a suíte unitária inteira e os arquivos de integração da coluna "Suite", com `flock` no banco compartilhado.
- Reverteu com `git checkout -- <arquivo>` e conferiu o md5 de volta ao original.

| # | File:line | Description | Suite (integração) | Killed? |
| - | --------- | ----------- | ------------------ | ------- |
| M1 | `src/modules/orders/domain/order-actions.ts:41` | Cancelar aceita `paid` (status e pagamento) | actions | ✅ Killed (unit 11, int 2) |
| M2 | `src/modules/orders/infrastructure/strapi/admin-order-repository.ts:51` | `UPDATE` condicional ignora o pagamento | repo, actions | ✅ Killed (`repo:159`) |
| M3 | `admin-order-repository.ts:158` | `updateIf` grava com `where: { id }`, sem guarda | repo, actions | ✅ Killed (int 7, incluindo os simultâneos) |
| M4 | `admin-order-repository.ts:164` | `claimLabel` sem a condição da trava | repo, label, auto | ✅ Killed (int 5) |
| M5 | `src/modules/orders/application/generate-label.ts:88` | Não consulta o Melhor Envio: `remote = null` | label | ✅ Killed (unit 8, int 5) |
| M6 | `src/modules/orders/infrastructure/melhor-envio/label-provider.ts:73` | `purchased: false` (recompraria carrinho pago) | provider, label | ✅ Killed (int 5) |
| M7a | `label-provider.ts:38` | Loga `[melhorenvio] <mensagem do erro>`, com o corpo da resposta (CPF e nome no teste) | label | ❌ **Survived** → fix 1 |
| M7b | `label-provider.ts:38` | O mesmo log com o prefixo `[pedidos-admin]` | label | ✅ Killed (`label:218`) |
| M8 | `src/modules/orders/application/change-order-status.ts:54` | Log da ação com o e-mail da cliente | actions | ✅ Killed (unit 1, int 1) |
| M9 | `src/modules/orders/infrastructure/http/admin-routes.ts:135` | Ações de status com a política de leitura | actions | ✅ Killed (4 casos 403) |
| M10 | `admin-routes.ts:121` | Etiqueta com a política de leitura | label | ✅ Killed (`label:210`) |
| M11 | `src/modules/orders/application/get-order-detail.ts:42` | Detalhe inclui `cartId` | read | ✅ Killed (unit 2, int 2) |
| M12a | `src/api/shipping/services/shipping.ts:113` | `createLabelForOrder` não chama o fluxo | auto, payment-regression, checkout-write-adapters | ✅ Killed (int 4, incluindo os 2 PAY-37) |
| M12b | `shipping.ts:115` | Automática engole qualquer erro | auto | ✅ Killed (`auto:66`) |
| M13 | `order-actions.ts:39` | Entregar aceita `paid` | actions | ✅ Killed (unit 8, int 1) |
| M14 | `order-actions.ts:98` | `>` → `>=` no limite de 64 | actions | ✅ Killed (unit 1, int 1) |
| M15 | `generate-label.ts:70-74` | Libera a trava só no sucesso (sem `finally`) | label | ✅ Killed (unit 7, int 4) |
| M16 | `src/modules/orders/domain/label-plan.ts:12` | Trava expira em 4 min | label | ✅ Killed (unit 3; a integração passa porque usa 1 e 6 min) |
| M17 | `order-actions.ts:40` | "Marcar como revisado" sem exigir `needsReview` | actions | ✅ Killed (unit 20, int 5) |
| M18 | `label-provider.ts:75` | Ignora `expired_at` e o status `expired` | provider, label | ❌ **Survived** → fix 2 |

**Sensor depth**: P0 manual (integridade de pedido, dinheiro da carteira do Melhor Envio, LGPD). 19 mutantes cobrindo os sete pontos de risco e as regras de transição.

**Result**: 17/19 killed - FAIL ❌

**Isolation**:
- Depois de cada mutante o arquivo voltou byte a byte (md5); no fim a worktree temporária só tinha `?? backend/node_modules`.
- A worktree foi removida com `git worktree remove --force` e `git worktree prune`; `git worktree list` não lista nenhuma `ped-*`.
- O `git status --porcelain` da árvore real ficou idêntico à linha de base (`diff` vazio) e o `md5sum -c` dos 10 arquivos passou.
- Nenhum `git stash` foi usado.

---

## Code Quality

| Principle | Status |
| --------- | ------ |
| Minimum code | ✅ Módulo `orders` em camadas, como o `checkout`; sem abstração sobrando |
| Surgical changes | ✅ Fora do módulo: `shipping.ts` (troca o fluxo antigo pelo caso de uso), `melhorEnvio.ts` (`findShipmentOrder` + extração de `requestHeaders`/`failure`), `index.ts` (registro das rotas), schema (+3 campos), `package.json` (typecheck do admin) |
| No scope creep | ✅ |
| Matches patterns | ✅ Fakes em memória, integração em Postgres real, erros de domínio mapeados na borda HTTP |
| Spec-anchored outcome check | ⚠️ Mensagens e status batem com a spec; PED-60 com asserção fraca, PED-42 sem o ramo expirado |
| Per-layer Coverage Expectation | ⚠️ Domínio e aplicação 1:1; rotas com sucesso, recusa, 401/403 e concorrência. A matriz pedia "cada rótulo" da página em teste unitário, mas 5 textos de AC estão escritos direto nos `.tsx` e escapam (PED-11, 16, 30, 66, 67) |
| Every test maps to a spec requirement | ✅ Exceção: o caso "marca antiga gerando" (`label:165`) mapeia a premissa da spec, não um PED |
| Documented guidelines followed | ✅ `.specs/STATE.md` AD-005/AD-006, `backend/vitest*.config.ts` |

Observações não bloqueantes:
- `actions:175` se chama "PED-34: pagamento confirmado depois da leitura vence o cancelamento", mas grava `paymentStatus: 'paid'` antes da requisição, então quem recusa é a regra do domínio, não o `UPDATE` condicional (M2 passa por ele). A corrida de verdade está coberta em `repo:159-164` e `change-order-status.test.ts:192-200`.
- `releaseLabel` limpa a trava sem conferir de quem ela é (`admin-order-repository.ts:177-178`). Se uma geração passar de 5 min e outra assumir a trava, a primeira, ao terminar, solta a trava da segunda. Com 5 chamadas de até 15 s o cenário é improvável, e a consulta ao Melhor Envio antes de comprar segura a maior parte do risco.
- A guarda `withoutLabel` usa `$null` (`admin-order-repository.ts:53`), mas `hasLabel` trata texto vazio como "sem etiqueta" (`text()` em `:33-35`). Um pedido com `melhor_envio_label_url = ''` passaria na checagem prévia e falharia no `claimLabel`, respondendo "A etiqueta já está sendo gerada" para sempre. Nada no código grava `''` hoje.

---

## Edge Cases

- [x] PED-65: busca limitada a 100 caracteres
- [x] PED-66: lista vazia com `total` 0 e `pageCount` 1 (texto da página por inspeção)
- [x] PED-67: nome do destinatário quando falta o da cliente (traço da página por inspeção)

---

## Gate Check

| Command (em `backend/`) | Exit | Saída |
| ----------------------- | ---- | ----- |
| `npm run typecheck` (projeto, módulos e admin) | 0 | ok |
| `npm run test:unit` | 0 | 23 files, 436 passed, 0 failed, 0 skipped |
| `flock <lock> npm run test:integration` | 0 | 16 files, 207 passed, 0 failed, 0 skipped (81 s) |
| `npm run build` (numa worktree temporária do `HEAD`) | 0 | admin panel construído |

- **Test count before feature** (`main` = `a30c833`, medido numa worktree temporária): unit 215, integração 92
- **Test count after feature**: unit 436, integração 207
- **Delta**: +221 unit, +115 integração
- **Testes existentes alterados**: só `checkout-write-adapters.int.test.ts` (+4 linhas, pedido pago antes de agendar a etiqueta) e o stub `support/melhor-envio-stub.ts` (carrinhos com estado, falhas por rota). Nenhuma asserção removida ou enfraquecida.
- **Skipped tests**: nenhum
- **Failures**: nenhuma

---

## Fix Plans

### Fix 1: asserção de log sem dado pessoal só olha o próprio prefixo (M7a)

- **Root cause**: `label:228-229` filtra as chamadas de `app.log.error`/`info` por `[pedidos-admin]` antes de conferir a ausência de CPF, nome e afins. Um log novo com outro prefixo, com o corpo da resposta do Melhor Envio, passa.
- **Fix task**: no teste PED-60/PED-59 (`label:218-240`), conferir a ausência dos dados pessoais e do texto do corpo simulado (`CPF ... inválido`) em **todas** as chamadas de `app.log.error`, `warn` e `info` feitas durante as duas gerações (mensagem e demais argumentos serializados), e manter a asserção exata da linha com prefixo. Fazer o mesmo no caminho automático com falha (`auto:66-79`), que passa pelo `strapi.log.error` do `label-scheduler.ts:15`.
- **Done when**: M7a morre; M7b continua morto.
- **Priority**: Major (LGPD)

### Fix 2: ramo "expirou" do PED-42 sem teste (M18)

- **Root cause**: o stub devolve sempre `expired_at: null` (`melhor-envio-stub.ts:73`) e o `CartStub` não tem estado de expirado; nenhum teste unitário de `findShipmentOrder` ou do provedor passa `expired_at` ou `status: 'expired'`.
- **Fix task**: acrescentar `expired` ao `CartStub` (devolvendo `status: 'expired'` e `expired_at`), um caso "expirado" em `provider:76-87` esperando `canceled: true`, e um caso HTTP em `label` com carrinho expirado → 409 com a mensagem do PED-42 e `purchases() toBe(0)`. Opcional: `melhorEnvio.test.ts` com `expired_at` preenchido.
- **Done when**: M18 morre.
- **Priority**: Major (AC P1 parcialmente descoberto)

### Fix 3 (opcional): textos de AC escritos direto nos componentes

- **Root cause**: "Precisa de revisão" (`OrderListPage.tsx:177`), "Motivo não informado." (`OrderDetailPage.tsx:229`), o texto do reembolso (`OrderDetailPage.tsx:44`), "Nenhum pedido encontrado." (`OrderListPage.tsx:132`) e o traço (`OrderListPage.tsx:161`) não passam por nenhum teste, embora a matriz de testes peça cada rótulo dos ACs em teste unitário.
- **Fix task**: mover os textos para `format.ts` (ou um `texts.ts`) e afirmar cada um em `format.test.ts`, como já é feito com `CANCEL_CONFIRMATION`.
- **Priority**: Minor

---

## Requirement Traceability Update

Não aplicado: o veredito é FAIL e este commit leva só o `validation.md`. Quando as correções 1 e 2 passarem por uma nova rodada, as 67 linhas podem ir de `Implementing` para `Verified`.

| Requirement | Previous Status | New Status |
| ----------- | --------------- | ---------- |
| PED-42, PED-60 | Implementing | ❌ Needs Fix |
| Demais 65 | Implementing | Implementing (verificáveis na rodada 2) |

---

## Lições candidatas

Não gravadas em `.specs/lessons.json`: ficam para a orquestradora decidir.

1. **Asserção de ausência em log precisa olhar todas as chamadas.** Filtrar as linhas pelo prefixo da própria feature antes de procurar dado pessoal deixa passar um vazamento num log com outro prefixo (M7a).
2. **AC com alternativas ("cancelado ou expirou") exige um stub capaz de produzir cada uma.** Um stub que fixa um campo (`expired_at: null`) deixa o ramo sem teste em todas as camadas (M18).
3. **Sem teste de DOM, texto citado em AC deve morar em módulo puro.** Texto escrito direto no componente escapa da matriz "cada rótulo em teste unitário".
4. **AC de concorrência deve dizer que mensagem a requisição perdedora recebe**, ou aceitar explicitamente a de conflito e a da regra de negócio (PED-36).

---

## Summary

**Overall**: ❌ Not Ready (dois testes a reforçar; nenhum defeito de produção encontrado)

**Spec-anchored check**: 55/67 ACs batem com a spec por teste; 2 gaps (PED-42 expirado, PED-60); 6 parciais e 4 só por inspeção, por decisão da spec; 3 spec-precision gaps
**Sensor**: 17/19 killed (sobreviventes M7a e M18)
**Gate**: 643 passed (436 unit + 207 integração), 0 failed, 0 skipped; typecheck e build ok

**What works**:
- lista, filtros, busca, paginação e detalhe com o mínimo de dados pessoais;
- todas as transições e recusas com as mensagens literais da spec;
- `UPDATE` condicional real, inclusive com requisições simultâneas;
- etiqueta retomando pelo estado do Melhor Envio, com trava atômica, uma compra só mesmo depois de falhas, nos fluxos manual e automático;
- 401/403 nas 7 rotas;
- o pagamento confirmado continua gerando a etiqueta.

**Issues found**: Fix 1 e Fix 2 (só testes); Fix 3 opcional.

**Next steps**: aplicar Fix 1 e Fix 2 e rodar a rodada 2 do Verifier.
