# Gestão de pedidos no admin do Strapi — Design

**Spec**: `.specs/features/pedidos-admin/spec.md`
**Status**: Approved

---

## Architecture Overview

Novo módulo `backend/src/modules/orders/` no padrão de AD-002, sem importar nada de `modules/checkout`. As regras de quais ações valem em cada status ficam no domínio; os casos de uso falam com portas; os adaptadores Strapi e Melhor Envio ficam na infraestrutura. As rotas de admin são registradas pelo próprio módulo no `register` de `src/index.ts`, com `type: 'admin'`, e a página vive em `src/admin/pages/orders/`.

### Abordagens avaliadas para rotas e página

| Abordagem | Prós | Contras | Escolha |
| --------- | ---- | ------- | ------- |
| **A. Rotas `type: 'admin'` registradas por `strapi.server.routes` no `register`; página em `src/admin` com `app.addMenuLink`** | Sem build extra; segue a arquitetura dos módulos; autenticação e RBAC do admin de graça | Rotas fora da pasta `src/api` | **Escolhida** |
| B. Plugin local em `src/plugins/pedidos` | Forma "oficial" de admin + rotas | Exige `@strapi/sdk-plugin`, `package.json` e build próprios; mais peças para a dona manter | Não |
| C. Rotas em `src/api/pedido/routes` | Junto do content type | O Strapi 5 força `type: 'content-api'` em `src/api` (`@strapi/core/dist/services/server/register-routes.js`), então o token de admin não autentica | Inviável |

```mermaid
graph TD
    subgraph Admin [src/admin]
        APP[app.tsx: addMenuLink 'pedidos'] --> PG[pages/orders/index.tsx]
        PG --> LIST[OrderListPage] & DET[OrderDetailPage]
        LIST & DET --> FMT[format.ts / actions.ts: lógica pura]
    end
    subgraph Http [modules/orders/infrastructure/http]
        RT[admin-routes.ts: type admin, prefix /pedidos-admin]
    end
    subgraph Infra [modules/orders/infrastructure]
        K[container.ts]
        REPO[strapi/admin-order-repository.ts]
        LP[melhor-envio/label-provider.ts]
    end
    subgraph App [modules/orders/application]
        L[ListOrders] & D[GetOrderDetail] & C[ChangeOrderStatus] & G[GenerateLabel]
        P[ports.ts]
    end
    subgraph Domain [modules/orders/domain]
        ACT[order-actions.ts]
        ADDR[shipping-address.ts]
        PLAN[label-plan.ts]
        ERR[errors.ts]
    end
    LIST & DET -- useFetchClient + token admin --> RT
    RT --> K --> L & D & C & G
    C --> ACT
    D --> ACT & ADDR
    G --> ACT & PLAN
    REPO & LP -. implementam .-> P
    LP --> ME[services/melhorEnvio.ts] --> MEAPI[(API do Melhor Envio)]
    LP --> SHIP[api::shipping.shipping productsForLabel]
    SCHED[checkout StrapiLabelScheduler] --> SHIPSVC[shipping.createLabelForOrder] --> G
```

### Rotas (prefixo `/pedidos-admin`, `type: 'admin'`)

| Método e caminho | Política | Caso de uso | Resposta |
| ---------------- | -------- | ----------- | -------- |
| `GET /orders?status=&needsReview=&q=&page=&pageSize=` | `admin::hasPermissions` leitura de Pedido | `ListOrders` | `{ data: OrderSummary[], meta: { pagination } }` |
| `GET /orders/:id` | leitura | `GetOrderDetail` | `{ data: OrderDetail }` |
| `POST /orders/:id/ship` `{ trackingCode }` | edição | `ChangeOrderStatus('ship')` | `{ data: OrderDetail }` |
| `POST /orders/:id/deliver` | edição | `ChangeOrderStatus('deliver')` | `{ data: OrderDetail }` |
| `POST /orders/:id/cancel` | edição | `ChangeOrderStatus('cancel')` | `{ data: OrderDetail }` |
| `POST /orders/:id/review` | edição | `ChangeOrderStatus('markReviewed')` | `{ data: OrderDetail }` |
| `POST /orders/:id/label` | edição | `GenerateLabel` | `{ data: OrderDetail }` |

Leitura = `['plugin::content-manager.explorer.read', 'api::pedido.pedido']`; edição = `['plugin::content-manager.explorer.update', 'api::pedido.pedido']`. Sem token, a estratégia `admin` do Strapi responde 401; sem permissão, a política responde 403.

### Ação de status (ship, deliver, cancel, markReviewed)

```mermaid
sequenceDiagram
    participant UI as OrderDetailPage
    participant R as admin-routes
    participant C as ChangeOrderStatus
    participant D as order-actions (domínio)
    participant O as AdminOrderRepository
    UI->>R: POST /orders/7/ship { trackingCode }
    R->>C: execute({ orderId, action, trackingCode, actor })
    C->>O: findById(7)
    C->>D: refusalFor('ship', pedido) / normalizeTrackingCode
    D-->>C: null (permitido) ou mensagem
    C->>O: updateIf(7, guardFor('ship'), { status: 'shipped', trackingCode })
    O-->>C: true | false (alguém mudou antes)
    C-->>R: OrderDetail | OrderChangedError (409)
```

### Geração de etiqueta (manual e automática)

```mermaid
sequenceDiagram
    participant G as GenerateLabel
    participant O as AdminOrderRepository
    participant P as label-plan (domínio)
    participant M as LabelProvider (Melhor Envio)
    G->>O: findById
    G->>G: regra do domínio (status, sem link) e dados mínimos
    G->>O: claimLabel(id, agora, agora - 5 min)
    alt trava ocupada
        G-->>G: LabelInProgressError (409)
    end
    alt existingCartId(cartId) é null
        G->>M: createCart → grava cartId
    else carrinho gravado
        G->>M: findCart(cartId)
        M-->>G: { purchased, generated, canceled } | null (404)
        G->>P: planLabel(estado)
    end
    G->>M: purchase? → generate? → print
    G->>O: saveLabelUrl
    G->>O: releaseLabel (sempre, em finally)
```

`createLabelForOrder` em `api/shipping/services/shipping.ts` passa a chamar `GenerateLabel` do container do módulo. O sentinela `'gerando'` deixa de ser gravado; o cálculo dos produtos (`buildShippingProducts`) vira o método público `productsForLabel` do serviço, usado pelo adaptador.

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --------- | -------- | ---------- |
| Padrão de módulo (domínio, portas, fakes, container) | `backend/src/modules/checkout/` | Mesma estrutura e estilo; nenhum import cruzado |
| `UPDATE` condicional com `updateMany` | `modules/checkout/infrastructure/strapi/order-repository.ts` (`applyTransition`) | Mesmo mecanismo em `updateIf` e `claimLabel` (AD-004) |
| Cliente do Melhor Envio | `backend/src/services/melhorEnvio.ts` | `addToCart`, `purchaseLabel`, `generateLabel`, `printLabel`; novo `findShipmentOrder` (GET) |
| Montagem dos produtos com peso e medidas | `backend/src/api/shipping/services/shipping.ts` (`buildShippingProducts`) | Exposto como `productsForLabel` |
| Stub do Melhor Envio | `backend/tests/integration/support/melhor-envio-stub.ts` | Ganha estado por carrinho, `GET /api/v2/me/orders/:id` e falha por rota |
| Fixtures e subida do Strapi | `backend/tests/integration/support/fixtures.ts`, `setup/strapi.ts` | Pedidos e produtos de teste |
| Componentes do admin | `@strapi/strapi/admin` (`Layouts`, `Page`, `useFetchClient`, `useNotification`, `ConfirmDialog`) e `@strapi/design-system` 2.0.1 | Página sem CSS próprio |

### Integration Points

| System | Integration Method |
| ------ | ------------------ |
| Admin do Strapi | `register(app)` em `src/admin/app.tsx` chama `app.addMenuLink` com `permissions` de leitura de Pedido |
| Servidor do Strapi | `register({ strapi })` em `src/index.ts` chama `strapi.server.routes(ordersAdminRouter(strapi))` |
| Content type Pedido | Campos novos `reviewedAt`, `reviewedBy` (privado), `melhor_envio_lock_at` (privado) |
| Etiqueta automática | `shipping.createLabelForOrder(orderId)` delega a `GenerateLabel` |

---

## Components

### `domain/order-actions.ts`

- **Purpose**: Tabela de ações permitidas por status e mensagens de recusa.
- **Interfaces**:
  - `availableActions(order: ActionableOrder): OrderAction[]` — ações permitidas, na ordem `generateLabel, ship, deliver, markReviewed, cancel`
  - `refusalFor(action, order): string | null` — mensagem de PED-23/25/27/28/29/33/43/44 ou `null`
  - `guardFor(action): OrderGuard` — condição do `UPDATE` condicional
  - `normalizeTrackingCode(raw: unknown): { ok: true; code } | { ok: false; message }`
- **Reuses**: nada; tipos `OrderStatus` e `PaymentStatus` próprios do módulo.

### `domain/shipping-address.ts`

- **Purpose**: `formatAddressLines(recipient): string[]` conforme PED-13; não devolve CPF nem telefone.

### `domain/label-plan.ts`

- **Purpose**: Decidir os passos da etiqueta.
- **Interfaces**:
  - `existingCartId(stored: string | null): string | null` — `null`, vazio e `'gerando'` viram `null`
  - `planLabel(remote: RemoteLabelState | null): { steps: LabelStep[] } | { blocked: 'canceled' }`
  - `lockStaleBefore(now: Date): Date` — `now - 5 min`

### `domain/errors.ts`

- **Purpose**: `OrderAdminError(publicMessage)` e subclasses `OrderNotFoundError`, `InvalidOrderInputError`, `ActionNotAllowedError`, `OrderChangedError`, `LabelInProgressError`, `LabelCanceledError`, `LabelDataMissingError`, `LabelFailedError(stage)`.

### `application/ports.ts`

- `AdminOrderRepository`: `list(query)`, `findById(id)`, `updateIf(id, guard, change)`, `claimLabel(id, now, staleBefore)`, `saveLabelCart(id, cartId)`, `saveLabelUrl(id, url)`, `releaseLabel(id)`
- `LabelProvider`: `createCart(order)`, `findCart(cartId)`, `purchase(cartId)`, `generate(cartId)`, `print(cartId)`; erros `LabelProviderError(stage, httpStatus)` e `LabelProductsIncompleteError`
- `Clock`, `Logger`, `AdminActor { id; name }`

### `application/list-orders.ts`

- `parseListQuery(raw)` (PED-04, 07, 08, 65) e `ListOrders.execute(raw)` → `{ items, pagination }`; aplica PED-67 ao nome.

### `application/get-order-detail.ts`

- `GetOrderDetail.execute(id)` → `OrderDetail` (PED-12 a 17), com `actions = availableActions(...)`; `toOrderDetail(record)` reaproveitado pelas ações.

### `application/change-order-status.ts`

- `ChangeOrderStatus.execute({ orderId, action, trackingCode?, actor })` para `ship`, `deliver`, `cancel`, `markReviewed`; lê, aplica a regra, grava com `updateIf`, registra o log (PED-59), devolve o detalhe.

### `application/generate-label.ts`

- `GenerateLabel.execute(orderId)` conforme o diagrama; traduz `LabelProviderError` em `LabelFailedError` com a mensagem da etapa (PED-48 a 51) e registra o log de PED-60.

### `infrastructure/strapi/admin-order-repository.ts`

- `strapi.db.query('api::pedido.pedido')`: `findMany`/`count` com `$or` de `$containsi`, `orderBy [{ createdAt: 'desc' }, { id: 'desc' }]`; todas as escritas com `updateMany` e `where` de guarda (não dispara o `beforeUpdate` de `lifecycles.ts`, como no checkout).

### `infrastructure/melhor-envio/label-provider.ts`

- Usa `productsForLabel` do serviço de frete e as funções de `services/melhorEnvio.ts`. Converte o erro `Melhor Envio [status] caminho: detalhe` em `LabelProviderError(stage, status)` sem o detalhe, que pode ecoar dados da cliente. `findCart` devolve `null` em 404 e mapeia `paid_at`, `generated_at`, `canceled_at` e `expired_at`.

### `infrastructure/container.ts` e `infrastructure/http/admin-routes.ts`

- `buildOrdersModule(strapi)` monta os casos de uso; `ordersAdminRouter(strapi)` devolve o router com handlers que traduzem HTTP ↔ caso de uso e erro ↔ status (`OrderNotFoundError` 404, `InvalidOrderInputError` 400, `ActionNotAllowedError`/`OrderChangedError`/`LabelInProgressError`/`LabelCanceledError` 409, `LabelDataMissingError` 422, `LabelFailedError` 502).

### Página do admin (`src/admin/pages/orders/`)

- `index.tsx`: `Routes` com `index` → lista e `:id` → detalhe.
- `OrderListPage.tsx`: filtros (`SingleSelect` de status, `Checkbox` "Só os que precisam de revisão", `TextInput` de busca com rótulo), `Table`, paginação, selo `Badge`.
- `OrderDetailPage.tsx`: seções de itens, valores, frete, endereço, datas; `Alert` de revisão; botões das ações permitidas; `Dialog` de envio com `Field.Root/Label/Input/Error`; `ConfirmDialog` para cancelar.
- `format.ts`: rótulos (PED-09, PED-10), `formatCurrency`, `formatDateTime` (`America/Sao_Paulo`), `errorMessageOf` (PED-64).
- `actions.ts`: `actionButtons(actions)` com rótulo, variante e se pede confirmação (PED-18, PED-31).

---

## Data Models

### Campos novos em `api::pedido.pedido`

```json
"reviewedAt": { "type": "datetime" },
"reviewedBy": { "type": "string", "private": true },
"melhor_envio_lock_at": { "type": "datetime", "private": true }
```

### `OrderSummary` (lista)

```typescript
interface OrderSummary {
  id: number;
  orderNumber: string;
  createdAt: string;
  customerName: string | null;
  customerEmail: string;
  total: number; // reais
  paymentMethod: 'pix' | 'card' | null;
  status: OrderStatus;
  needsReview: boolean;
}
```

### `OrderDetail` (detalhe)

```typescript
interface OrderDetail {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: 'pix' | 'card' | null;
  customer: { name: string | null; email: string };
  dates: { createdAt: string; paidAt: string | null; canceledAt: string | null };
  items: Array<{ productName: string; variantDescription: string | null; quantity: number; unitPrice: number; lineTotal: number }>;
  totals: { subtotal: number; couponCode: string | null; couponDiscount: number; pixDiscount: number; shipping: number; total: number };
  shipping: { service: string | null; carrier: string | null; deadlineDays: number | null; trackingCode: string | null; labelUrl: string | null };
  addressLines: string[];
  review: { needed: boolean; reason: string | null; reviewedAt: string | null; reviewedBy: string | null };
  actions: OrderAction[];
}
```

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| -------------- | -------- | ----------- |
| Ação fora da regra | `ActionNotAllowedError` → 409 | Mensagem da regra; o botão nem aparecia |
| Pedido mudou entre leitura e escrita | `updateIf` devolve `false` → `OrderChangedError` → 409 | "O pedido foi alterado enquanto você olhava..." |
| Melhor Envio fora do ar ou recusando | `LabelProviderError(stage, status)` → `LabelFailedError` → 502 + log sem dados pessoais | Mensagem da etapa; trava liberada; pode tentar de novo |
| Processo cai no meio da etiqueta | Trava expira em 5 min (PED-46); estado real vem do Melhor Envio | Pode tentar de novo depois de 5 min, sem compra dupla |
| Erro de banco | Propaga → 500 do Strapi | "Algo deu errado. Tente de novo." |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| ------- | -------------------- | ------ | ---------- |
| Sentinela `'gerando'` nunca expira se o processo cai | `backend/src/api/shipping/services/shipping.ts:118-121` | Pedido fica sem etiqueta para sempre | Substituído pela trava com expiração (`melhor_envio_lock_at`) |
| Falha depois do carrinho não registra se a compra aconteceu | `backend/src/api/shipping/services/shipping.ts:159-167` | Tentar de novo às cegas compraria duas vezes | Consulta ao Melhor Envio antes de comprar (PED-38 a 42) |
| Valores de status do Melhor Envio não documentados | docs `GET /api/v2/me/orders/{id}` só mostram `posted` | Mapeamento errado de "pago" | Decide pelos campos de data (`paid_at`, `generated_at`, `canceled_at`, `expired_at`), documentados no exemplo; verificação manual no sandbox |
| Mensagem de erro do Melhor Envio inclui até 500 caracteres do corpo | `backend/src/services/melhorEnvio.ts:93-96` | Dado pessoal no log | Adaptador descarta o detalhe; log só com etapa e status (PED-60) |
| `GET /api/me/pedidos/:id` devolve a linha crua | `backend/src/api/pedido/controllers/pedido.ts` (`meOne`) | Campos novos (nome de quem revisou) chegariam à cliente | Fora do escopo; pendência já registrada no STATE; campos novos marcados `private` para o caminho sanitizado |
| `@strapi/design-system` não está no `package.json` | `backend/package.json` | Um `npm ci` que mude o hoisting quebraria o build do admin | Registrado nas assumptions; recomendado adicionar a dependência com rede disponível |
| Lista crua de Pedidos no Content Manager continua editável | admin do Strapi | Dona pode mudar status sem regra | Fora do escopo; anotado para decisão de permissões |

---

## Tech Decisions (only non-obvious ones)

| Decision | Choice | Rationale |
| -------- | ------ | --------- |
| Rotas de admin fora de `src/api` | `strapi.server.routes({ type: 'admin' })` no `register` | Única forma sem plugin; ver tabela de abordagens |
| Autorização | `admin::hasPermissions` com as permissões do Content Manager sobre Pedido | Reaproveita o RBAC; a dona controla no próprio admin |
| Escritas pelo Query Engine (`updateMany`) | Em vez de `strapi.documents().update` | A Document Service API não aceita `where` de guarda; AD-004 exige `UPDATE` condicional |
| Fonte de verdade da etiqueta | Estado consultado no Melhor Envio | Mesmo princípio de AD-007 aplicado à compra da etiqueta |
| Ações devolvem o detalhe | Cada `POST` responde o `OrderDetail` novo | A página atualiza sem segunda requisição |

> Decisão candidata a projeto (para o orquestrador avaliar em STATE.md): rotas de admin de módulos são registradas com `strapi.server.routes({ type: 'admin', prefix })` no `register`, protegidas por `admin::hasPermissions` com as permissões do Content Manager do content type.
