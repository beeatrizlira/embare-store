# Gestão de pedidos no admin do Strapi — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/pedidos-admin/design.md`
**Status**: In Progress
**Branch**: `feat/pedidos-admin` (local; push só com autorização)

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `.specs/STATE.md` AD-005 (Vitest; unitários com fakes; integração em Postgres real), AD-006 (TypeScript estrito em `src/modules`), `backend/vitest.config.ts`, `backend/vitest.integration.config.ts`. Amostras: `backend/src/modules/checkout/**/*.test.ts`, `backend/tests/integration/*.int.test.ts`. O backend não tem jsdom nem Testing Library, então componentes React do admin ficam no build gate.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Domínio (`modules/orders/domain`) | unit | Todos os ramos; 1:1 com os ACs; todos os edge cases listados | `backend/src/modules/orders/domain/*.test.ts` | `npm run test:unit` |
| Aplicação (`modules/orders/application`) | unit | Todos os ramos com fakes em memória; 1:1 com os ACs; conteúdo do log | `backend/src/modules/orders/application/*.test.ts` | `npm run test:unit` |
| Cliente Melhor Envio (`src/services/melhorEnvio.ts`) | unit | Caminho novo: sucesso, 404, erro | `backend/src/services/*.test.ts` | `npm run test:unit` |
| Adaptadores Strapi e Melhor Envio | integration | Consultas e escritas principais + guardas + erros, em Postgres real | `backend/tests/integration/*.int.test.ts` | `flock <lock> npm run test:integration` |
| Rotas de admin | integration | Todas as rotas: sucesso, cada transição permitida e recusada, 401/403, concorrência, etiqueta retomando | `backend/tests/integration/*.int.test.ts` | `flock <lock> npm run test:integration` |
| Lógica pura da página (`src/admin/pages/orders/*.ts`) | unit | Cada rótulo e formato dos ACs; regra de botões | `backend/src/admin/pages/orders/*.test.ts` | `npm run test:unit` |
| Componentes React do admin, schema, config | none | - (typecheck do admin + `npm run build` + verificação manual) | - | build gate |

## Gate Check Commands

> Generated from codebase - confirm before Execute. Todos rodam dentro de `backend/`. `<lock>` = `/tmp/claude-1000/s/752083685494/scratchpad/integration.lock` (Postgres compartilhado na porta 54329).

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Tarefas só com testes unitários | `npm run typecheck && npm run test:unit` |
| Full | Tarefas com testes de integração | `npm run typecheck && npm run test:unit && flock <lock> npm run test:integration` |
| Build | Fim de fase, schema, componentes do admin | Full + `npm run build` |

---

## Execution Plan

Fases em sequência; tarefas em ordem dentro de cada fase.

### Phase 1: Domínio

```
T1 → T2 → T3
```

### Phase 2: Aplicação

```
T3 → T4 → T5 → T6 → T7
```

### Phase 3: Infraestrutura e rotas

```
T7 → T8 → T9 → T10 → T11 → T12 → T13 → T14 → T15
```

### Phase 4: Página do admin

```
T15 → T16 → T17 → T18 → T19
```

---

## Task Breakdown

### T1: Criar as regras de ação do pedido no domínio

**What**: `availableActions`, `refusalFor`, `guardFor` e `normalizeTrackingCode`, com os tipos de status do módulo e as classes de erro em `domain/errors.ts`.
**Where**: `backend/src/modules/orders/domain/order-actions.ts`
**Depends on**: None
**Reuses**: estilo de `modules/checkout/domain/payment-transitions.ts`
**Requirement**: PED-19, PED-21, PED-22, PED-23, PED-25, PED-27, PED-28, PED-29, PED-33, PED-43, PED-44

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cada um dos 8 status devolve exatamente as ações da tabela de PED-19 (com e sem revisão, com e sem etiqueta)
- [x] `refusalFor` devolve as mensagens literais de PED-23, 25, 27, 28, 29, 33, 43 e 44
- [x] `guardFor` devolve os status (e pagamentos/revisão) de origem de cada ação
- [x] Código com espaços nas pontas é aparado; vazio e > 64 caracteres recusados com as mensagens de PED-21 e PED-22
- [x] O domínio não importa Strapi, `fetch`, `process.env` nem relógio
- [x] Gate check passes: Quick
- [x] Test count: ≥ 20 testes novos passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done
**Commit**: `feat(pedidos): adiciona regras de ação do pedido no domínio`

---

### T2: Formatar o endereço de entrega em linhas

**What**: `formatAddressLines(recipient)` conforme PED-13, sem CPF nem telefone.
**Where**: `backend/src/modules/orders/domain/shipping-address.ts`
**Depends on**: T1
**Reuses**: formato de `recipient_address` gravado por `modules/checkout`
**Requirement**: PED-13, PED-15

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Endereço completo vira as quatro linhas de PED-13, com CEP `00000-000`
- [x] Sem complemento, a segunda linha não tem " - "
- [x] Endereço ausente vira lista vazia; campos vazios não geram linhas com separadores soltos
- [x] Nenhuma linha contém o CPF nem o telefone
- [x] Gate check passes: Quick
- [x] Test count: ≥ 5 testes novos passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(pedidos): formata o endereço de entrega em linhas`

---

### T3: Planejar os passos da etiqueta

**What**: `existingCartId`, `planLabel` e `lockStaleBefore` (5 min).
**Where**: `backend/src/modules/orders/domain/label-plan.ts`
**Depends on**: T2
**Reuses**: nada
**Requirement**: PED-37, PED-38, PED-39, PED-40, PED-41, PED-42, PED-46

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `null`, vazio e `'gerando'` não contam como carrinho; um id real conta
- [x] Sem carrinho (ou 404): `createCart, purchase, generate, print`; não pago: `purchase, generate, print`; pago: `generate, print`; gerado: `print`
- [x] Cancelado ou expirado: `{ blocked: 'canceled' }`
- [x] `lockStaleBefore(now)` é exatamente 5 min antes
- [x] Gate check passes: Quick
- [x] Test count: ≥ 8 testes novos passam

**Tests**: unit
**Gate**: build
**Status**: ✅ Done

**Commit**: `feat(pedidos): planeja os passos da etiqueta pelo estado no melhor envio`

---

### T4: Listar pedidos

**What**: `parseListQuery` e `ListOrders`, as portas do módulo (`ports.ts`) e os fakes em memória (`application/testing/fakes.ts`).
**Where**: `backend/src/modules/orders/application/list-orders.ts`
**Depends on**: T3
**Reuses**: padrão de fakes de `modules/checkout/application/testing/fakes.ts`
**Requirement**: PED-02, PED-03, PED-04, PED-05, PED-06, PED-07, PED-08, PED-65, PED-66, PED-67

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Status válido vira filtro; inválido lança `InvalidOrderInputError("Filtro de status inválido.")`
- [x] `needsReview=true` filtra; qualquer outro valor não filtra
- [x] `q` é aparado; vazio não filtra; > 100 caracteres usa os 100 primeiros
- [x] `page`/`pageSize` inválidos viram 1/20; `pageSize` acima de 100 vira 100
- [x] `pagination` traz `page`, `pageSize`, `pageCount` (mínimo 1) e `total`
- [x] Sem `customerName`, usa o nome do destinatário; sem os dois, `null`
- [x] Gate check passes: Quick
- [x] Test count: ≥ 12 testes novos passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(pedidos): adiciona caso de uso de lista de pedidos`

---

### T5: Montar o detalhe do pedido

**What**: `GetOrderDetail` e `toOrderDetail`, com ações permitidas e dados da revisão.
**Where**: `backend/src/modules/orders/application/get-order-detail.ts`
**Depends on**: T4
**Reuses**: `availableActions`, `formatAddressLines`
**Requirement**: PED-12, PED-14, PED-15, PED-17, PED-18

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Detalhe traz todos os campos de PED-12 com os valores do pedido
- [x] Pedido inexistente lança `OrderNotFoundError("Pedido não encontrado.")`
- [x] O detalhe serializado não contém `publicToken`, CPF, telefone, id do checkout nem id do carrinho
- [x] `review` traz motivo (notas), `reviewedAt` e `reviewedBy`
- [x] `actions` é o resultado de `availableActions` para o pedido
- [x] Gate check passes: Quick
- [x] Test count: ≥ 6 testes novos passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(pedidos): adiciona caso de uso de detalhe do pedido`

---

### T6: Mudar o status do pedido

**What**: `ChangeOrderStatus` para `ship`, `deliver`, `cancel` e `markReviewed`, com `UPDATE` condicional e log.
**Where**: `backend/src/modules/orders/application/change-order-status.ts`
**Depends on**: T5
**Reuses**: `refusalFor`, `guardFor`, `normalizeTrackingCode`, `toOrderDetail`
**Requirement**: PED-20, PED-21, PED-22, PED-23, PED-24, PED-25, PED-26, PED-27, PED-28, PED-29, PED-32, PED-33, PED-34, PED-35, PED-59

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cada ação permitida grava o destino de PED-20, 24, 26, 32 e devolve o detalhe novo
- [x] Cada ação recusada lança `ActionNotAllowedError` com a mensagem da regra e não grava
- [x] Código inválido lança `InvalidOrderInputError` e não grava
- [x] `updateIf` recebe a guarda de `guardFor`; se devolve `false`, lança `OrderChangedError` com a mensagem de PED-35
- [x] Revisão grava `reviewedAt` do relógio e `reviewedBy` (nome e sobrenome, ou e-mail)
- [x] Log com id do pedido, ação e id da admin; sem nome, e-mail, CPF, telefone ou endereço
- [x] Gate check passes: Quick
- [x] Test count: ≥ 16 testes novos passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(pedidos): adiciona caso de uso de mudança de status`

---

### T7: Gerar a etiqueta retomando de onde parou

**What**: `GenerateLabel` com trava, consulta ao Melhor Envio, passos de `planLabel`, mensagens por etapa e log.
**Where**: `backend/src/modules/orders/application/generate-label.ts`
**Depends on**: T6
**Reuses**: `planLabel`, `existingCartId`, `lockStaleBefore`, `refusalFor`
**Requirement**: PED-37, PED-38, PED-39, PED-40, PED-41, PED-42, PED-43, PED-44, PED-45, PED-46, PED-47, PED-48, PED-49, PED-50, PED-51, PED-52, PED-60

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cada estado do carrinho chama só os passos de PED-37 a 41 (fake registra as chamadas) e grava carrinho e link
- [x] Cancelado: `LabelCanceledError` sem compra
- [x] Pedido com etiqueta ou fora de pago/em preparação: recusa sem chamar o provedor nem pegar a trava
- [x] Trava ocupada: `LabelInProgressError` sem chamar o provedor; `claimLabel` recebe `now - 5 min`
- [x] A trava é liberada no sucesso e em cada erro
- [x] Falha em cada etapa vira `LabelFailedError` com a mensagem literal de PED-48 a 51; o carrinho já gravado continua
- [x] Dados faltando (antes da trava) ou produtos sem medidas: `LabelDataMissingError` sem compra
- [x] Log da falha com id do pedido, etapa e status HTTP, sem dados da cliente
- [x] Gate check passes: Quick
- [x] Test count: ≥ 16 testes novos passam

**Tests**: unit
**Gate**: build
**Status**: ✅ Done

**Commit**: `feat(pedidos): gera etiqueta retomando de onde parou`

---

### T8: Adicionar os campos de revisão e de trava ao pedido

**What**: `reviewedAt`, `reviewedBy` (privado) e `melhor_envio_lock_at` (privado) no schema do Pedido.
**Where**: `backend/src/api/pedido/content-types/pedido/schema.json`
**Depends on**: T7
**Reuses**: nada
**Requirement**: PED-17, PED-32, PED-45

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Três campos novos no schema, sem mudar os existentes
- [x] Strapi sobe e a suíte de integração existente continua verde
- [x] Gate check passes: Full

**Tests**: none
**Gate**: build
**Status**: ✅ Done

**Commit**: `feat(pedidos): adiciona campos de revisão e trava da etiqueta`

---

### T9: Implementar o repositório de pedidos do admin

**What**: `StrapiAdminOrderRepository` com lista, busca, paginação, `findById`, `updateIf`, `claimLabel`, `saveLabelCart`, `saveLabelUrl`, `releaseLabel`.
**Where**: `backend/src/modules/orders/infrastructure/strapi/admin-order-repository.ts`
**Depends on**: T8
**Reuses**: `updateMany` condicional de `modules/checkout/infrastructure/strapi/order-repository.ts`
**Requirement**: PED-02, PED-03, PED-05, PED-06, PED-07, PED-34, PED-45, PED-46, PED-47

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Lista ordenada por `createdAt` desc; filtros de status, revisão e busca (número, nome, e-mail, sem caixa) em Postgres real
- [x] `total` conta com os mesmos filtros
- [x] `updateIf` só altera quando a guarda bate e devolve `false` quando não bate
- [x] `claimLabel` pega trava vazia ou com 5 min ou mais, recusa trava recente, recusa pedido com link ou fora de pago/em preparação
- [x] `releaseLabel` limpa a trava
- [x] Gate check passes: Full
- [x] Test count: ≥ 10 testes novos passam

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(pedidos): adiciona repositório de pedidos do admin`

---

### T10: Consultar um envio no Melhor Envio

**What**: `findShipmentOrder(id)` com `GET /api/v2/me/orders/{id}`, devolvendo `null` em 404.
**Where**: `backend/src/services/melhorEnvio.ts`
**Depends on**: T9
**Reuses**: `melhorEnvioFetch`, `requireEnv`, `getBaseUrl`
**Requirement**: PED-38, PED-39, PED-40, PED-41, PED-49

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Faz `GET` com o token e devolve `status`, `paid_at`, `generated_at`, `canceled_at`, `expired_at`
- [x] 404 devolve `null`; outro erro lança `Melhor Envio [status] caminho: ...`
- [x] Chamadas `POST` existentes continuam iguais
- [x] Gate check passes: Quick
- [x] Test count: ≥ 3 testes novos passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(frete): consulta o estado de um envio no melhor envio`

---

### T11: Implementar o provedor de etiqueta do Melhor Envio

**What**: `MelhorEnvioLabelProvider`, `productsForLabel` público no serviço de frete e stub do Melhor Envio com estado por carrinho, `GET /orders/:id` e falha por rota.
**Where**: `backend/src/modules/orders/infrastructure/melhor-envio/label-provider.ts`
**Depends on**: T10
**Reuses**: `services/melhorEnvio.ts`, `buildShippingProducts` de `api/shipping/services/shipping.ts`
**Requirement**: PED-38, PED-39, PED-40, PED-41, PED-48, PED-49, PED-50, PED-51, PED-52, PED-60

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `createCart` envia o carrinho com os produtos do banco e devolve o id
- [x] `findCart` mapeia não pago, pago, gerado, cancelado e 404 (`null`)
- [x] Erro HTTP vira `LabelProviderError(etapa, status)` sem o corpo da resposta na mensagem
- [x] Produto sem medidas vira `LabelProductsIncompleteError`
- [x] Testes existentes da etiqueta continuam verdes com o stub novo
- [x] Gate check passes: Full
- [x] Test count: ≥ 7 testes novos passam

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(pedidos): adiciona provedor de etiqueta do melhor envio`

---

### T12: Expor lista e detalhe nas rotas de admin

**What**: `buildOrdersModule` (container), `ordersAdminRouter` com `GET /orders` e `GET /orders/:id`, registro no `register` de `src/index.ts`, helpers de admin nos testes.
**Where**: `backend/src/modules/orders/infrastructure/http/admin-routes.ts`
**Depends on**: T11
**Reuses**: estratégia de autenticação `admin` e política `admin::hasPermissions` do Strapi
**Requirement**: PED-02, PED-03, PED-04, PED-05, PED-06, PED-07, PED-08, PED-12, PED-13, PED-14, PED-15, PED-55, PED-56, PED-65, PED-66, PED-67

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Sem token: 401 nas duas rotas; admin sem leitura de Pedido: 403
- [x] Lista via HTTP com filtros, busca, paginação e ordem; status inválido 400 com a mensagem
- [x] Detalhe via HTTP com os campos de PED-12; inexistente e id não numérico 404
- [x] Respostas sem `publicToken`, CPF, telefone, `paymentCheckoutId` e id do carrinho
- [x] Gate check passes: Full
- [x] Test count: ≥ 10 testes novos passam

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(pedidos): expõe lista e detalhe de pedidos nas rotas de admin`

---

### T13: Expor as ações de status nas rotas de admin

**What**: `POST /orders/:id/ship|deliver|cancel|review` com mapeamento de erros para HTTP.
**Where**: `backend/src/modules/orders/infrastructure/http/admin-routes.ts` (modify)
**Depends on**: T12
**Reuses**: `ChangeOrderStatus`
**Requirement**: PED-19, PED-20, PED-21, PED-22, PED-23, PED-24, PED-25, PED-26, PED-27, PED-28, PED-29, PED-32, PED-33, PED-34, PED-35, PED-36, PED-57, PED-59

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cada transição permitida via HTTP grava o destino e responde 200 com o detalhe
- [x] Cada transição recusada responde 400/409 com a mensagem e o pedido fica igual no banco
- [x] Cancelar não mexe em estoque nem cupom
- [x] Revisão grava `reviewedAt` e `reviewedBy` da admin do token
- [x] Duas requisições simultâneas: um 200 e um 409, pedido no destino
- [x] Sem token 401; admin só com leitura 403 e pedido igual
- [x] Gate check passes: Full
- [x] Test count: ≥ 14 testes novos passam

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(pedidos): expõe ações de status nas rotas de admin`

---

### T14: Expor a geração de etiqueta na rota de admin

**What**: `POST /orders/:id/label` com o Melhor Envio stubado.
**Where**: `backend/src/modules/orders/infrastructure/http/admin-routes.ts` (modify)
**Depends on**: T13
**Reuses**: `GenerateLabel`, stub de T11
**Requirement**: PED-37, PED-38, PED-39, PED-40, PED-41, PED-42, PED-43, PED-44, PED-45, PED-46, PED-47, PED-48, PED-49, PED-50, PED-51, PED-52, PED-60

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Primeira geração cria carrinho, compra, gera, imprime e grava o link (200)
- [x] Falha na geração (502 com a mensagem) e nova tentativa: uma única chamada de compra no total
- [x] Carrinho já pago no stub: nenhuma chamada de compra
- [x] Cancelado: 409; com etiqueta: 409; trava recente: 409 sem chamada ao Melhor Envio; trava velha: gera
- [x] Dados faltando: 422
- [x] Duas gerações simultâneas: uma compra no máximo
- [x] Log da falha sem dados da cliente
- [x] Gate check passes: Full
- [x] Test count: ≥ 9 testes novos passam

**Tests**: integration
**Gate**: full
**Status**: ✅ Done

**Commit**: `feat(pedidos): expõe geração de etiqueta na rota de admin`

---

### T15: Usar o mesmo fluxo na etiqueta automática

**What**: `createLabelForOrder` delega a `GenerateLabel`; sai o sentinela `'gerando'`.
**Where**: `backend/src/api/shipping/services/shipping.ts`
**Depends on**: T14
**Reuses**: `buildOrdersModule`
**Requirement**: PED-53

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Pagamento confirmado gera a etiqueta pelo fluxo novo (testes PAY-37 continuam verdes)
- [x] Com a trava ocupada, a etiqueta automática não chama o Melhor Envio
- [x] Automática que falhou na geração e manual em seguida: uma compra no total
- [x] Gate check passes: Build
- [x] Test count: ≥ 2 testes novos passam

**Tests**: integration
**Gate**: build
**Status**: ✅ Done

**Commit**: `refactor(frete): gera a etiqueta automática pelo fluxo de pedidos`

---

### T16: Criar rótulos e formatos da página

**What**: Rótulos de status, pagamento e forma de pagamento; `formatCurrency`, `formatDateTime`, `errorMessageOf`.
**Where**: `backend/src/admin/pages/orders/format.ts`
**Depends on**: T15
**Reuses**: `Intl.NumberFormat` e `Intl.DateTimeFormat` com `pt-BR`
**Requirement**: PED-09, PED-10, PED-64

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Os 8 rótulos de PED-09 e os de forma de pagamento de PED-10
- [x] `1234.56` → `R$ 1.234,56`; data ISO → `dd/mm/aaaa hh:mm` em Brasília
- [x] `errorMessageOf` usa a mensagem do backend ou "Algo deu errado. Tente de novo."
- [x] Gate check passes: Quick
- [x] Test count: ≥ 8 testes novos passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(pedidos): adiciona rótulos e formatos da página de pedidos`

---

### T17: Definir os botões de ação da página

**What**: `actionButtons(actions)` com rótulo, variante e confirmação.
**Where**: `backend/src/admin/pages/orders/actions.ts`
**Depends on**: T16
**Reuses**: tipo `OrderAction` (cópia do contrato HTTP)
**Requirement**: PED-18, PED-31

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Só gera botões para as ações recebidas, na ordem recebida
- [x] Rótulos: "Gerar etiqueta", "Marcar como enviado", "Marcar como entregue", "Marcar como revisado", "Cancelar pedido"
- [x] Só "Cancelar pedido" pede confirmação; só "Marcar como enviado" pede código
- [x] Gate check passes: Quick
- [x] Test count: ≥ 4 testes novos passam

**Tests**: unit
**Gate**: quick
**Status**: ✅ Done

**Commit**: `feat(pedidos): define os botões de ação da página de pedidos`

---

### T18: Criar a lista de pedidos no admin

**What**: Item "Pedidos" no menu (`app.tsx`), roteador da página, `OrderListPage` com filtros, busca, tabela, selo e paginação; script de typecheck do admin.
**Where**: `backend/src/admin/pages/orders/OrderListPage.tsx`
**Depends on**: T17
**Reuses**: `Layouts`, `Page`, `useFetchClient` de `@strapi/strapi/admin`; `@strapi/design-system`
**Requirement**: PED-01, PED-09, PED-10, PED-11, PED-58, PED-61, PED-66, PED-67

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Menu com permissão de leitura de Pedido; rota `pedidos/*`
- [x] Filtros e busca com rótulo visível; tabela com as colunas de PED-02; selo de revisão; "Nenhum pedido encontrado."
- [x] Typecheck do admin passa (`tsc -p src/admin/tsconfig.json`, incluído em `npm run typecheck`)
- [x] Gate check passes: Build

**Tests**: none
**Gate**: build
**Status**: ✅ Done

**Commit**: `feat(pedidos): adiciona a lista de pedidos ao admin`

---

### T19: Criar o detalhe do pedido no admin

**What**: `OrderDetailPage` com seções, aviso de revisão, botões das ações, diálogo de envio com erro no campo, confirmação de cancelamento e resultado da etiqueta.
**Where**: `backend/src/admin/pages/orders/OrderDetailPage.tsx`
**Depends on**: T18
**Reuses**: `actionButtons`, `format.ts`, `ConfirmDialog`, `useNotification`
**Requirement**: PED-12, PED-16, PED-17, PED-18, PED-30, PED-31, PED-54, PED-61, PED-62, PED-63, PED-64

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Todas as seções de PED-12 visíveis; endereço em linhas; link da etiqueta abre em nova aba
- [x] Aviso de revisão com motivo ou "Motivo não informado."; texto do Asaas para pedido pago
- [x] Botões só das ações permitidas; cancelar pede confirmação; envio pede código com erro ligado ao campo
- [x] Notificação de sucesso ou erro e detalhe recarregado depois de cada ação
- [x] Gate check passes: Build

**Tests**: none
**Gate**: build
**Status**: ✅ Done

**Commit**: `feat(pedidos): adiciona o detalhe do pedido ao admin`

---

## Task Granularity Check

| Task | Scope | Status |
| ---- | ----- | ------ |
| T1 | 1 módulo de regras (+ erros) | ✅ Granular |
| T2 | 1 função | ✅ Granular |
| T3 | 3 funções coesas | ✅ Granular |
| T4 | 1 caso de uso (+ portas e fakes que ele inaugura) | ⚠️ OK, coeso |
| T5 | 1 caso de uso | ✅ Granular |
| T6 | 1 caso de uso | ✅ Granular |
| T7 | 1 caso de uso | ✅ Granular |
| T8 | 1 arquivo de schema | ✅ Granular |
| T9 | 1 adaptador | ✅ Granular |
| T10 | 1 função | ✅ Granular |
| T11 | 1 adaptador (+ método exposto e stub de teste) | ⚠️ OK, coeso |
| T12 | 2 endpoints de leitura (+ container e registro) | ⚠️ OK, coeso |
| T13 | 4 endpoints do mesmo caso de uso | ⚠️ OK, coeso |
| T14 | 1 endpoint | ✅ Granular |
| T15 | 1 função | ✅ Granular |
| T16 | 1 arquivo de funções puras | ✅ Granular |
| T17 | 1 função | ✅ Granular |
| T18 | 1 página (+ item de menu) | ✅ Granular |
| T19 | 1 página | ✅ Granular |

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T1 | None | início da Phase 1 | ✅ Match |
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
| T16 | T15 | T15 → T16 | ✅ Match |
| T17 | T16 | T16 → T17 | ✅ Match |
| T18 | T17 | T17 → T18 | ✅ Match |
| T19 | T18 | T18 → T19 | ✅ Match |

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| ---- | --------------------------- | --------------- | --------- | ------ |
| T1–T3 | Domínio | unit | unit | ✅ OK |
| T4–T7 | Aplicação | unit | unit | ✅ OK |
| T8 | Schema | none | none | ✅ OK |
| T9 | Adaptador Strapi | integration | integration | ✅ OK |
| T10 | Cliente Melhor Envio | unit | unit | ✅ OK |
| T11 | Adaptador Melhor Envio | integration | integration | ✅ OK |
| T12–T14 | Rotas de admin | integration | integration | ✅ OK |
| T15 | Serviço de frete (fluxo da etiqueta) | integration | integration | ✅ OK |
| T16–T17 | Lógica pura da página | unit | unit | ✅ OK |
| T18–T19 | Componentes React do admin | none | none | ✅ OK |
