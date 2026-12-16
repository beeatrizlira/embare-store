# Pagamento com Pix e cartão parcelado — Design

**Spec**: `.specs/features/pagamento-pix-parcelado/spec.md`
**Context**: `.specs/features/pagamento-pix-parcelado/context.md`
**Status**: Draft

---

## Architecture Overview

Arquitetura limpa incremental dentro do Strapi (AD-002). O fluxo de checkout e pagamento sai de `api/pedido/services/pedido.ts` e vai para um módulo próprio, em três camadas. As dependências apontam só para dentro: a infraestrutura conhece a aplicação, a aplicação conhece o domínio, o domínio não conhece ninguém.

```mermaid
graph TD
    subgraph Interface [Strapi: interface]
        R[routes custom-pedido.ts] --> C[controllers pedido.ts]
    end
    subgraph Infra [modules/checkout/infrastructure]
        K[container.ts: composição]
        SG[StripePaymentGateway]
        OR[StrapiOrderRepository]
        TX[StrapiTransactionRunner]
        CA[StrapiCatalog]
        CO[StrapiCouponValidator]
        SH[StrapiShippingQuoter]
        IN[StrapiInventory]
        LB[StrapiLabelScheduler]
    end
    subgraph App [modules/checkout/application]
        UC1[CreateCheckout]
        UC2[HandlePaymentEvent]
        UC3[GetCheckoutStatus]
        P[ports.ts]
    end
    subgraph Domain [modules/checkout/domain]
        M[Money]
        PM[PaymentMethod]
        PR[Pricing]
        ST[PaymentTransitions]
        E[errors]
    end
    C --> K
    K --> UC1 & UC2 & UC3
    UC1 & UC2 & UC3 --> P
    UC1 & UC2 & UC3 --> Domain
    SG & OR & TX & CA & CO & SH & IN & LB -. implementam .-> P
    SG --> Stripe[(Stripe)]
    OR & TX & CA & IN --> DB[(Postgres via Strapi)]
    SH --> ME[(Melhor Envio)]
```

### Fluxo do checkout (POST /api/checkout/session)

```mermaid
sequenceDiagram
    participant F as Frontend
    participant C as Controller
    participant U as CreateCheckout
    participant D as Domínio
    participant P as Portas (Strapi, Stripe, ME)
    F->>C: itens, endereço, frete, paymentMethod
    C->>U: executar(input, usuário?)
    U->>D: parsePaymentMethod
    U->>P: catálogo.precificar(itens)
    U->>P: cupom.validar(código, subtotal)
    U->>P: frete.cotar(cep, itens, serviço)
    U->>D: calculateOrderTotals(...)
    U->>P: pedidos.criar(rascunho)
    U->>P: gateway.criarSessao(pedido, linhas)
    alt Stripe falha
        U->>P: pedidos.cancelar(id)
        U-->>C: PaymentUnavailableError
    end
    U->>P: pedidos.vincularSessao(id, sessão)
    U-->>C: { orderNumber, checkoutUrl }
```

### Fluxo do webhook (POST /api/stripe/webhook)

O controller verifica a assinatura pelo gateway, que traduz o evento do Stripe para um `PaymentEvent` do domínio (`paid`, `pending`, `failed`, `expired`, `refunded`, `partially_refunded`, `ignored`). `HandlePaymentEvent` aplica a transição.

### Fluxo do status (GET /api/checkout/status/:sessionId)

O controller valida o formato do id. `GetCheckoutStatus` lê só o banco e devolve a visão pública. O Stripe não é consultado (PAY-25 e dependência externa).

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --------- | -------- | ---------- |
| `normalizeCartItems`, limites de carrinho | `backend/src/utils/cart.ts` | Reusar na entrada do `CreateCheckout` |
| `resolveOptionalUser` | `backend/src/utils/optional-user.ts` | Controller continua usando |
| Rate limit | `backend/src/middlewares/rate-limit.ts` | Nova rota de status, 60/min |
| `applyOrderStock`, `registerCouponUsage`, `releaseCouponUsage`, `StockShortageError` | `backend/src/api/pedido/utils/inventory.ts` | Envolvidos por `StrapiInventory`; o SQL atômico não muda |
| `validateForSubtotal` | `backend/src/api/cupom/services/cupom.ts` | Envolvido por `StrapiCouponValidator` |
| `findOption` | `backend/src/api/shipping/services/shipping.ts` | Envolvido por `StrapiShippingQuoter` |
| `createLabelForOrder` | `backend/src/api/shipping/services/shipping.ts` | Envolvido por `StrapiLabelScheduler` |
| Precificação de itens, número do pedido, URL de imagem, `distributeDiscountByLine` | `backend/src/api/pedido/services/pedido.ts` | Movidos: precificação e imagem para `StrapiCatalog`; número do pedido para `StrapiOrderRepository`; rateio do desconto para `Money.allocate` |
| Roteiro de verificação com 23 checagens | scratchpad desta sessão | Vira a suíte de integração de regressão (T4) |

### Integration Points

| System | Integration Method |
| ------ | ------------------ |
| Stripe Checkout | `StripePaymentGateway` com o SDK `stripe@20.4`; cliente injetado para teste |
| Postgres | Via `strapi.db.query` e knex em transação, só dentro dos adaptadores |
| Melhor Envio | Indireto, pelos services de frete já existentes |
| Frontend | Contrato HTTP: `POST /api/checkout/session` ganha `paymentMethod`; novo `GET /api/checkout/status/:sessionId` |

---

## Components

### Domínio — `backend/src/modules/checkout/domain/`

TypeScript puro. Proibido importar Strapi, Stripe, `process.env` ou relógio.

#### Money (`money.ts`)

- **Purpose**: Valor em centavos inteiros, sem erro de ponto flutuante (AD-003).
- **Interfaces**:
  - `Money.fromCents(n: number): Money`: rejeita não inteiro e negativo
  - `Money.fromReais(n: number): Money`: `Math.round(n * 100)`
  - `plus(o)`, `minus(o)`: `minus` satura em zero
  - `percent(basisPoints: number): Money`: arredonda meio para cima (500 = 5%)
  - `allocate(parts: Money[]): Money[]`: rateia um desconto proporcionalmente às partes, a soma fecha exata
  - `cents`, `toReais()`, `isZero()`

#### PaymentMethod (`payment-method.ts`)

- `type PaymentMethod = 'pix' | 'card'`
- `parsePaymentMethod(raw: unknown): PaymentMethod`: lança `InvalidPaymentMethodError` ("Escolha a forma de pagamento.")

#### Pricing (`pricing.ts`)

- `PIX_DISCOUNT_BASIS_POINTS = 500`
- `calculateOrderTotals({ lines: Money[], couponDiscount: Money, shipping: Money, method }): OrderTotals`
  - `subtotal = Σ lines`; `couponDiscount` limitado ao subtotal
  - `pixDiscount = method === 'pix' ? (subtotal − couponDiscount).percent(500) : 0`
  - `total = subtotal − couponDiscount − pixDiscount + shipping`
  - `total ≤ 0` → `NonPositiveTotalError` ("Total do pedido deve ser maior que zero.")
- `discountedLines(lines, couponDiscount + pixDiscount): Money[]`: linhas de produto já com desconto, para o Stripe (o Checkout não aceita linha negativa)

#### PaymentTransitions (`payment-transitions.ts`)

- **Purpose**: Uma tabela única com as transições válidas do pagamento. A infraestrutura usa a tabela como guarda do `UPDATE ... WHERE` atômico (AD-004).

| Evento | Estados de pagamento de origem | Resultado (status / paymentStatus) |
| ------ | ------------------------------ | ---------------------------------- |
| `paid` | `unpaid`, `failed` | `paid` / `paid` |
| `failed` | `unpaid` | `payment_failed` / `failed` |
| `expired` | `unpaid`, `failed` | `canceled` / inalterado |
| `refunded` | `paid`, `partially_refunded` | `refunded` / `refunded` |
| `partially_refunded` | `paid` | inalterado / `partially_refunded` |
| `pending` | (nenhum) | sem mudança |

- `transitionFor(event): { from: PaymentStatus[]; to: Partial<OrderState> } | null`

#### Errors (`errors.ts`)

- `CheckoutError` (base, com `publicMessage`); subclasses: `InvalidPaymentMethodError`, `NonPositiveTotalError`, `InvalidCheckoutInputError`, `CheckoutNotFoundError`, `PaymentUnavailableError`.

### Aplicação — `backend/src/modules/checkout/application/`

#### Ports (`ports.ts`)

```typescript
interface Tx { readonly __brand: 'Tx' }
interface TransactionRunner { run<T>(work: (tx: Tx) => Promise<T>): Promise<T> }

interface ProductCatalog { price(items: CartItem[]): Promise<PricedLine[]> }
interface CouponValidator {
  validate(code: string, subtotal: Money, customer: CustomerRef): Promise<{ couponId: number; code: string; discount: Money }>
}
interface ShippingQuoter { quote(zipcode: string, items: CartItem[], serviceId: number | null): Promise<ShippingQuote> }

interface OrderRepository {
  create(draft: OrderDraft): Promise<{ id: number; orderNumber: string }>
  attachSession(id: number, sessionId: string): Promise<void>
  cancel(id: number): Promise<void>
  findByPaymentRefs(refs: PaymentRefs): Promise<OrderSnapshot | null>
  findBySessionId(sessionId: string): Promise<OrderSnapshot | null>
  applyTransition(id: number, event: PaymentEventType, refs: PaymentRefs, tx?: Tx, extra?: { stockApplied?: boolean }): Promise<boolean>
  flagForReview(id: number, note: string): Promise<void>
}

interface Inventory {
  decrease(items: OrderItem[], tx: Tx): Promise<void>  // lança StockShortageError
  increase(items: OrderItem[], tx: Tx): Promise<void>
}
interface CouponUsage {
  register(couponId: number, tx: Tx): Promise<boolean>
  release(couponId: number, tx: Tx): Promise<void>
}

interface PaymentGateway {
  createSession(input: SessionRequest): Promise<{ sessionId: string; url: string }>
  parseWebhook(rawBody: Buffer | string, signature: string): PaymentEvent  // lança InvalidSignatureError
}
interface LabelScheduler { schedule(orderId: number): void }
interface Logger { warn(msg: string): void; error(msg: string, err?: unknown): void }
```

`Tx` é opaco: a aplicação só repassa. Os fakes ignoram; o adaptador Strapi carrega o `trx` do knex.

#### CreateCheckout (`create-checkout.ts`)

- **Requisitos**: PAY-04 a PAY-09, PAY-15, PAY-16, PAY-27, PAY-29, PAY-30
- **Entrada**: `{ items, recipient, customerEmail, couponCode?, shippingServiceId, paymentMethod, userId? }`. Campos de preço ou total enviados pelo cliente nem entram no tipo (PAY-09).
- **Passos**: método → precificar → cupom → frete → totais → criar pedido → sessão → vincular. Falha no gateway → `cancel` + log com id do pedido → `PaymentUnavailableError`.
- **Validação de recebedor**: reusa as regras de `normalizeRecipient`, movidas para `application/recipient.ts`.

#### HandlePaymentEvent (`handle-payment-event.ts`)

- **Requisitos**: PAY-10 a PAY-14, PAY-31 a PAY-37
- `paid`: transação com `applyTransition(paid, stockApplied: true)` + `inventory.decrease` + `couponUsage.register`. Em `StockShortageError`: nova transação com `stockApplied: false` + cupom, depois `flagForReview`. Cupom acima do limite → `flagForReview`. Pago sem revisão → `labels.schedule`.
- `failed`, `expired`, `partially_refunded`: `applyTransition` simples.
- `refunded`: transação com `applyTransition` + `inventory.increase` (se `stockApplied`) + `couponUsage.release`.
- `pending`, `ignored`: não faz nada.
- Mesma lógica de hoje, agora testável sem banco.

#### GetCheckoutStatus (`get-checkout-status.ts`)

- **Requisitos**: PAY-23, PAY-25
- `executar(sessionId)`: formato `/^cs_(test|live)_[A-Za-z0-9]{1,200}$/` senão `CheckoutNotFoundError`; busca; devolve `{ orderNumber, status, paymentStatus, paymentMethod, total }`.

### Infraestrutura — `backend/src/modules/checkout/infrastructure/`

| Adaptador | Arquivo | Responsabilidade |
| --------- | ------- | ---------------- |
| `StripePaymentGateway` | `stripe/stripe-payment-gateway.ts` | Monta a sessão por método (PAY-06, 07, 15); verifica assinatura; traduz evento (lógica atual de `extractStripeRefs` + checagem de `payment_status`) |
| `StrapiOrderRepository` | `strapi/order-repository.ts` | Converte Money ↔ decimal; gera número do pedido; vincula cliente; `applyTransition` = `updateMany` com guarda da tabela de transições |
| `StrapiTransactionRunner` | `strapi/transaction-runner.ts` | `strapi.db.transaction`, entrega o `trx` como `Tx` |
| `StrapiCatalog` | `strapi/catalog.ts` | Preço de produto/variante, estoque visível, URL pública da imagem |
| `StrapiCouponValidator` | `strapi/coupon-validator.ts` | Envolve `validateForSubtotal` |
| `StrapiShippingQuoter` | `strapi/shipping-quoter.ts` | Envolve `findOption` |
| `StrapiInventory` + `StrapiCouponUsage` | `strapi/inventory.ts` | Envolvem `inventory.ts` |
| `StrapiLabelScheduler` | `strapi/label-scheduler.ts` | `setImmediate` + `createLabelForOrder`, loga falha |
| Composição | `container.ts` | `buildCheckoutModule(strapi)`; único lugar que lê `process.env` do módulo |

**Sessão Stripe por método:**

| Campo | Pix | Cartão |
| ----- | --- | ------ |
| `payment_method_types` | `['pix']` | `['card']` |
| `payment_method_options` | `{ pix: { expires_after_seconds: 1800 } }` | `{ card: { installments: { enabled: true } } }` |
| `expires_at` | agora + 1860 s | omitido (24 h) |
| `line_items` | linhas com cupom + Pix rateados, mais frete | linhas com cupom rateado, mais frete |
| `metadata` | `{ orderId }` | `{ orderId }` |

A sessão expira em 31 min, não 30, porque o Stripe exige no mínimo 30 min contados pelo relógio dele. 1 min de folga evita recusa por diferença de relógio.

### Interface Strapi

- `backend/src/api/pedido/routes/custom-pedido.ts`: nova rota `GET /checkout/status/:sessionId`, `auth: false`, rate limit 60/min.
- `backend/src/api/pedido/controllers/pedido.ts`: `createCheckoutSession`, `stripeWebhook` e o novo `checkoutStatus` só convertem HTTP ↔ caso de uso. Mapeamento: `CheckoutError` → 400 com `publicMessage`; `CheckoutNotFoundError` → 404; assinatura inválida → 400; resto → 500 genérico e log.
- `backend/src/api/pedido/services/pedido.ts`: perde os métodos migrados; o `getStripeClient` duplicado no controller sai.

### Frontend — `frontend/src/`

| Componente | Arquivo | Requisitos |
| ---------- | ------- | ---------- |
| Cliente da API | `services/Strapi/Checkout.ts` | Envia `paymentMethod`; novo `getCheckoutStatus(sessionId)` |
| Prévia de preço | `utils/pixPreview.ts` | `pixPreview(subtotal, shipping)`: mesma regra de 5% para exibir; o servidor é a fonte da verdade |
| Seletor | `components/PaymentMethodSelector/index.tsx` | PAY-01, PAY-02. `fieldset` + `legend` + rádios nativos |
| Fluxo | `components/CheckoutFlow/index.tsx` | PAY-03. Seletor depois do frete; botão desabilitado sem método; troca o texto técnico sobre "Stripe Hosted Checkout" por texto para a cliente |
| Carrinho | `components/CartPage/index.tsx` | Repassa `paymentMethod` |
| Estado da página | `components/CheckoutSuccessPage/successView.ts` | `deriveSuccessView(resposta, tempoDecorrido)` → `confirming`, `confirmed`, `not_completed`, `timeout`, `not_found`. Função pura |
| Polling | `hooks/useCheckoutStatus.ts` | A cada 3 s, até 60 s, para no estado final |
| Página | `components/CheckoutSuccessPage/index.tsx` | PAY-17 a PAY-26. `useSearchParams` dentro de `Suspense`; `role="status"`; limpa o carrinho só em `confirmed` |

---

## Data Models

### Pedido (Strapi `api::pedido.pedido`), campos novos

```json
"paymentMethod": { "type": "enumeration", "enum": ["pix", "card"] },
"pixDiscount": { "type": "decimal", "default": 0 }
```

`paymentMethod` é opcional no schema porque pedidos antigos não têm. `discountTotal` continua sendo só o desconto do cupom.

### Tipos do domínio

```typescript
type PaymentStatus = 'unpaid' | 'paid' | 'partially_refunded' | 'refunded' | 'failed'
type OrderStatus = 'pending_payment' | 'paid' | 'processing' | 'shipped' | 'delivered' | 'canceled' | 'payment_failed' | 'refunded'
type PaymentEventType = 'paid' | 'pending' | 'failed' | 'expired' | 'refunded' | 'partially_refunded' | 'ignored'

interface OrderTotals { subtotal: Money; couponDiscount: Money; pixDiscount: Money; shipping: Money; total: Money }
interface PricedLine { productId: number; variantId: number | null; name: string; quantity: number; lineTotal: Money; imageUrl?: string }
interface PaymentEvent { type: PaymentEventType; refs: PaymentRefs }
interface PaymentRefs { orderId?: number; sessionId?: string; paymentIntentId?: string; customerId?: string; paymentMethod?: string }
interface PublicCheckoutStatus { orderNumber: string; status: OrderStatus; paymentStatus: PaymentStatus; paymentMethod: PaymentMethod | null; total: number }
```

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| -------------- | -------- | ----------- |
| `paymentMethod` inválido | `InvalidPaymentMethodError` → 400 | "Escolha a forma de pagamento." |
| Total ≤ 0 | `NonPositiveTotalError` → 400 | "Total do pedido deve ser maior que zero." |
| Carrinho, endereço, frete ou cupom inválidos | Erros já existentes → 400 | Mensagem atual |
| Stripe fora ao criar sessão | Pedido cancelado, log com id, 500 | "Não foi possível iniciar o pagamento agora." |
| Webhook com assinatura inválida | 400, nada muda | Nenhum (Stripe reenvia) |
| Pago sem estoque | Pedido pago + `needsReview` + nota | Cliente vê "confirmado"; a loja revisa |
| `session_id` inválido ou desconhecido | 404 | "Não encontramos este pedido." |
| Rede falha durante o polling | Conta como tentativa; continua até 60 s | Mensagem de pendência ou de tempo esgotado |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| ------- | -------------------- | ------ | ---------- |
| Migração do fluxo de pagamento pode quebrar garantias já verificadas | `backend/src/api/pedido/services/pedido.ts:647` | Estoque ou cupom aplicados duas vezes | T4 escreve a suíte de regressão antes de mexer; ela precisa continuar verde após T19 |
| Backend sem `strict` no TypeScript | `backend/tsconfig.json:8` | Erros de tipo passam despercebidos | Módulo novo checado com `tsconfig.modules.json` estrito (AD-006) |
| `tests/` e configs de teste seriam compilados pelo Strapi | `backend/tsconfig.json:19` | Arquivos de teste no `dist` | Adicionar `tests/`, `vitest*.ts` ao `exclude` em T1 |
| Regra de 5% duplicada no frontend para prévia | `frontend/src/utils/pixPreview.ts` | Prévia diferente do cobrado | Mesmos casos de teste nos dois lados; a página do Stripe mostra o valor oficial |
| Frontend não tem campo de cupom | `frontend/src/components/CheckoutFlow/index.tsx` | Prévia não considera cupom | Fora de escopo; registrar no checklist |
| Parcelamento 6x sem juros não documentado para Brasil | Painel do Stripe | Cliente vê outro número de parcelas | UAT em modo de teste antes do lançamento; configurar no painel |
| Rate limit em memória atrás de proxy | `backend/src/middlewares/rate-limit.ts` | Todos os IPs viram um só | Já no checklist de infra (configurar `proxy` no Strapi) |
| Eventos `async_payment_*` precisam estar ativos no webhook do Stripe | Painel do Stripe | Pix pago não confirma | Item no checklist de lançamento; UAT cobre |
| Boot do Strapi deixa arquivos velhos em `dist/` | `backend/dist` | Rotas removidas continuam ativas | Harness de integração limpa `dist` antes de compilar |

---

## Tech Decisions (only non-obvious ones)

| Decision | Choice | Rationale |
| -------- | ------ | --------- |
| Onde escolher a forma de pagamento | No nosso checkout, uma sessão Stripe por método | Preço da sessão é fixo; desconto Pix só é seguro se o servidor souber a forma antes |
| Desconto no Stripe | Rateado nas linhas de produto | Checkout não aceita linha negativa; já é o padrão atual com cupom |
| Expiração da sessão Pix | 1860 s | Mínimo de 30 min do Stripe + folga de relógio |
| Página de status lê o banco, não o Stripe | Sim | Sem dependência externa, sem expor chave, resposta rápida |
| Estado da página de sucesso | Função pura + hook fino | Testável sem DOM e sem timers reais |

Decisões de projeto (AD-001 a AD-006) estão em `.specs/STATE.md`.
