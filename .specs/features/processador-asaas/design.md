# Troca do processador de pagamento: Stripe → Asaas — Design

**Spec**: `.specs/features/processador-asaas/spec.md`
**Status**: Approved

---

## Architecture Overview

A troca acontece atrás da porta `PaymentGateway`, como previsto em AD-002. Pedido, estoque, cupom, transações e regras de preço continuam como estão. Mudam três pontos:

1. **Adaptador:** sai `StripePaymentGateway` e entra `AsaasPaymentGateway`, em `infrastructure/asaas/`. Ele usa `fetch` nativo; não existe SDK oficial.
2. **Webhook:** o webhook deixa de trazer a verdade e passa a ser só um aviso. O Asaas não assina o webhook e não tem endpoint para consultar um checkout. Por isso, a cada aviso válido, o backend lista as cobranças avulsas do checkout (`GET /v3/payments?checkoutSession=<id>`) e as cobranças dos clientes do Asaas com o CPF do pedido (`GET /v3/customers?cpfCnpj=<cpf>`, depois `GET /v3/payments?customer=<id>`). Só conta cobrança cujo `checkoutSession` é o do pedido. O evento de domínio sai da soma do que foi cobrado e do que foi estornado.
3. **Página de sucesso:** acha o pedido por um token público aleatório, e não mais pelo `session_id` do Stripe.

```mermaid
graph TD
    subgraph Interface [Strapi: interface]
        R[routes custom-pedido.ts] --> C[controllers pedido.ts]
    end
    subgraph Infra [modules/checkout/infrastructure]
        K[container.ts]
        AG[AsaasPaymentGateway]
        AH[asaas-http.ts]
        OR[StrapiOrderRepository]
        OUT[demais adaptadores Strapi: sem mudança]
    end
    subgraph App [modules/checkout/application]
        UC1[CreateCheckout]
        UC2[HandlePaymentNotice]
        UC3[GetCheckoutStatus]
        P[ports.ts]
    end
    subgraph Domain [modules/checkout/domain]
        REC[payment-reconciliation.ts]
        ST[payment-transitions.ts]
        PR[pricing / money: sem mudança]
    end
    C --> K --> UC1 & UC2 & UC3
    UC2 --> REC
    UC2 --> ST
    AG --> AH --> Asaas[(API do Asaas)]
    AG & OR & OUT -. implementam .-> P
```

### Fluxo do checkout (POST /api/checkout/session)

```mermaid
sequenceDiagram
    participant F as Frontend
    participant U as CreateCheckout
    participant O as StrapiOrderRepository
    participant G as AsaasPaymentGateway
    participant A as API do Asaas
    F->>U: itens, endereço, frete, paymentMethod
    U->>U: preço, cupom, frete, totais (sem mudança)
    U->>O: create(rascunho)
    O-->>U: { id, orderNumber, publicToken }
    U->>G: createCheckout({ orderId, publicToken, method, linhas, cliente })
    G->>A: POST /v3/checkouts (externalReference = orderId)
    alt 400 do Asaas
        U->>O: cancel(id)
        U-->>F: 400 "Confira nome, CPF, celular e endereço e tente novamente."
    else timeout, 5xx, 401
        U->>O: cancel(id)
        U-->>F: 502 "Não foi possível iniciar o pagamento. Tente novamente."
    end
    U->>O: attachCheckout(id, checkoutId)
    U-->>F: { orderNumber, checkoutUrl, ... }
```

### Fluxo do webhook (POST /api/asaas/webhook)

```mermaid
sequenceDiagram
    participant A as Asaas
    participant C as Controller
    participant G as AsaasPaymentGateway
    participant H as HandlePaymentNotice
    participant D as reconcilePayment (domínio)
    A->>C: POST + header asaas-access-token
    C->>G: parseNotice(corpo, token)
    alt token ausente ou errado
        C-->>A: 401
    end
    G-->>C: PaymentNotice { signal, checkoutId?, externalReference? }
    C->>H: execute(notice)
    H->>H: acha o pedido por checkoutId, senão por externalReference
    H->>G: fetchPaymentSnapshot(checkoutId, customerCpf)
    alt API do Asaas falhou
        H-->>C: erro, e o controller responde 500 (Asaas reenvia)
    end
    H->>D: reconcilePayment(snapshot, signal)
    D-->>H: paid | partially_refunded | refunded | expired | ignored
    H->>H: confirm / refund / applyTransition (lógica atual)
    C-->>A: 200
```

### Fluxo do status (GET /api/checkout/status/:token)

Igual ao atual. A busca passa a ser por `publicToken`, validado pelo formato `^[A-Za-z0-9_-]{22}$`. O Asaas não é consultado.

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --------- | -------- | ---------- |
| `HandlePaymentEvent.confirm` / `refund` | `backend/src/modules/checkout/application/handle-payment-event.ts` | Mantidos como estão. A classe vira `HandlePaymentNotice`: busca o snapshot, reconcilia e chama os mesmos métodos. |
| Tabela de transições | `backend/src/modules/checkout/domain/payment-transitions.ts` | Sem mudança. `paid` sai de `unpaid` mesmo com o pedido `canceled`, o que já cobre o ASA-30. |
| `applyTransition` com UPDATE condicional | `backend/src/modules/checkout/infrastructure/strapi/order-repository.ts` | Mantido. Muda só o mapeamento de refs para colunas. |
| `calculateOrderTotals`, `discountedLines`, `Money` | `backend/src/modules/checkout/domain/` | Sem mudança. As linhas vão para `items` do Asaas em reais com 2 casas. |
| `normalizeRecipient` | `backend/src/modules/checkout/application/recipient.ts` | Fonte do `customerData` |
| Rate limit da rota de status | `backend/src/api/pedido/routes/custom-pedido.ts` | Mantido (60/min, escopo `checkout-status`) |
| Padrão do stub de `fetch` | `backend/tests/integration/support/melhor-envio-stub.ts` | Modelo para `asaas-stub.ts`, que substitui `stripe-fake.ts` |
| Suíte de regressão de pagamento | `backend/tests/integration/payment-regression.int.test.ts` | Os cenários são mantidos; troca só o disparo (webhook do Asaas mais stub da API) |
| Estados da página de sucesso | `frontend/src/components/CheckoutSuccessPage/successView.ts` | Sem mudança; muda só o parâmetro lido da URL |

### Integration Points

| System | Integration Method |
| ------ | ------------------ |
| Asaas: criar checkout | `POST {base}/v3/checkouts`, header `access_token`, timeout de 10 s |
| Asaas: cancelar checkout | Não usado. Se o pedido for cancelado antes do pagamento, o checkout expira sozinho. |
| Asaas: conferir pagamento | `GET {base}/v3/payments?checkoutSession=<id>` e `GET {base}/v3/customers?cpfCnpj=<cpf>` em paralelo; para cada cliente, `GET {base}/v3/payments?customer=<id>`; `limit=100` com paginação por `offset` até 10 páginas; timeout de 5 s por chamada |
| Asaas: webhook | `POST /api/asaas/webhook`, eventos `CHECKOUT_PAID`, `CHECKOUT_EXPIRED`, `CHECKOUT_CANCELED`, `PAYMENT_REFUNDED`, `PAYMENT_PARTIALLY_REFUNDED`, envio `SEQUENTIALLY` |
| Postgres | Schema do Pedido: saem 4 colunas `stripe*`, entram `paymentCheckoutId` e `publicToken` |
| Frontend | `?session_id=` vira `?pedido=`; `createCheckoutSession` continua lendo `checkoutUrl` |

---

## Confirmado no sandbox (22/12/2026)

| Fato | Evidência |
| ---- | --------- |
| Checkout de cartão com `chargeTypes: [DETACHED, INSTALLMENT]` e `maxInstallmentCount: 6` mostra de 1x a 6x, sem juros | Página do checkout: "Pagar em 6x de R$ 28,35" para R$ 170,14 |
| Checkout Pix com `minutesToExpire: 30` é aceito | Resposta `status: ACTIVE` |
| `customerData` preenche a página; celular inválido é recusado | Erro 400 "O campo phoneNumber é inválido." com `11999999999` |
| `successUrl`, `cancelUrl` e `expiredUrl` recusam `http://localhost` | Erro 400 "O campo successUrl é inválido." |
| URLs https com query string são aceitas e devolvidas como foram enviadas | `successUrl: https://loja.example.com/checkout/sucesso?pedido=abc_DEF-123` |
| Não existe `GET /v3/checkouts/{id}` nem listagem de checkouts | 404 nas duas rotas; a referência só documenta criar e cancelar |
| O filtro `checkoutSession` da lista de cobranças funciona para cobranças avulsas | Um id inventado devolve 0 cobranças com 1 cobrança na conta; o Pix pago aparece |
| As parcelas do cartão não aparecem no filtro `checkoutSession` de `/payments` | UAT: checkout pago em 6x devolveu 0 cobranças |
| `GET /v3/installments` ignora `checkoutSession` | UAT: um id inventado devolveu o parcelamento de outro checkout; o pedido 6 (Pix expirado) virou pago com o parcelamento do pedido 5 |
| Cada checkout pago cria um cliente com o CPF da `customerData`; `customers?cpfCnpj=` e `payments?customer=` filtram | CPF inventado → 0 clientes; o cliente do checkout em 6x tem exatamente as 6 parcelas, todas com `checkoutSession` |
| A lista de cobranças traz `refunds[]` com `status` e `value` por estorno | Estorno parcial de R$ 20 apareceu em `refunds` com status `AWAITING_CRITICAL_ACTION_AUTHORIZATION` |
| Um estorno só conta depois de concluído | A cobrança continuou `RECEIVED`, e o estorno ficou aguardando autorização de ação crítica |
| O Strapi carrega o `.env` com `dotenv`, sem expansão de `$` | `@strapi/core/dist/configuration/index.js` usa `dotenv.config`. A chave `$aact_...` chega inteira. |

**Não confirmado (verificar no UAT):**
- Quantas cobranças um checkout de cartão parcelado cria. A reconciliação soma todas as cobranças do checkout, então funciona com uma cobrança por parcela ou com uma só.
- Se a cobrança herda a `externalReference` do checkout. O design não depende disso.

---

## Components

### Domínio: `payment-reconciliation.ts` (novo)

- **Purpose**: decide o evento de pagamento a partir do que o Asaas cobrou e estornou.
- **Location**: `backend/src/modules/checkout/domain/payment-reconciliation.ts`
- **Interfaces**:
  - `reconcilePayment(snapshot: PaymentSnapshot, signal: NoticeSignal): PaymentEventType`
- **Rules**, em ordem:
  1. `refunded > 0` e `refunded >= captured` → `refunded`
  2. `refunded > 0` → `partially_refunded`
  3. `captured > 0` → `paid`
  4. `signal === 'closed'` → `expired`
  5. caso contrário → `ignored`, cobrindo o ASA-14 (aviso de pago sem cobrança confirmada)
- **Dependencies**: `Money`
- **Reuses**: `PaymentEventType`

```ts
export type NoticeSignal = 'paid' | 'closed' | 'refund';

export interface PaymentSnapshot {
  captured: Money;
  refunded: Money;
}
```

### Aplicação: portas (`ports.ts`)

Saem `SessionRequest`, `CreatedSession`, `parseWebhook`, `attachSession`, `findBySessionId` e `PaymentRefs.paymentIntentId/customerId/sessionId`.

```ts
export interface CheckoutCustomer {
  name: string; cpf: string; email: string; phone: string;
  zipcode: string; street: string; number: string; complement: string; neighborhood: string;
}

export interface CheckoutRequest {
  orderId: number;
  publicToken: string;
  method: PaymentMethod;
  lines: SessionLine[];
  customer: CheckoutCustomer;
}

export interface CreatedCheckout { checkoutId: string; url: string; }

export interface PaymentNotice {
  signal: NoticeSignal | 'ignored';
  checkoutId: string | null;
  orderId: number | null;
}

export class InvalidWebhookTokenError extends Error {}
export class PaymentProviderRejectedError extends Error {}
export class PaymentProviderUnavailableError extends Error {}

export interface PaymentGateway {
  createCheckout(input: CheckoutRequest): Promise<CreatedCheckout>;
  parseNotice(body: unknown, token: string): PaymentNotice;
  fetchPaymentSnapshot(checkoutId: string, customerCpf: string | null): Promise<PaymentSnapshot>;
}

export interface CreatedOrder { id: number; orderNumber: string; publicToken: string; }

export interface OrderRepository {
  create(draft: OrderDraft): Promise<CreatedOrder>;
  attachCheckout(id: number, checkoutId: string): Promise<void>;
  cancel(id: number): Promise<void>;
  findByCheckout(ref: { checkoutId: string | null; orderId: number | null }): Promise<OrderSnapshot | null>;
  findByPublicToken(token: string): Promise<OrderSnapshot | null>;
  applyTransition(id: number, event: PaymentEventType, tx?: Tx, extra?: { stockApplied?: boolean }): Promise<boolean>;
  flagForReview(id: number, note: string): Promise<void>;
}
```

`OrderSnapshot` ganha `paymentCheckoutId: string | null` e `customerCpf: string | null` (o CPF de `recipient_address`). Com ele, `HandlePaymentNotice` consulta o snapshot quando o pedido foi achado por `externalReference` (ASA-41).

### Aplicação: `CreateCheckout` (alterado)

- Chama `createCheckout` com `publicToken` e `customer` vindos do `recipient`.
- `PaymentProviderRejectedError`: cancela o pedido e lança `InvalidCheckoutInputError('Confira nome, CPF, celular e endereço e tente novamente.')` (ASA-33).
- Qualquer outro erro: cancela o pedido e lança `PaymentUnavailableError`, com a mensagem nova "Não foi possível iniciar o pagamento. Tente novamente." (ASA-32).
- O resultado perde `stripeCheckoutSessionId`.

### Aplicação: `HandlePaymentNotice` (renomeia `HandlePaymentEvent`)

1. `signal === 'ignored'` → `{ handled: false }`.
2. Acha o pedido por `findByCheckout`; sem pedido → `{ handled: true, updated: false }` (ASA-16).
3. `checkoutId = order.paymentCheckoutId ?? notice.checkoutId`: o id gravado no pedido prevalece sobre o do aviso; se não houver nenhum → sem mudança.
4. `snapshot = await payments.fetchPaymentSnapshot(checkoutId, order.customerCpf)`. Um erro sobe, e o controller responde 500 (ASA-17).
5. `event = reconcilePayment(snapshot, notice.signal)` e a mesma distribuição de hoje: `paid` → `confirm`; `refunded` → `refund`; o resto → `applyTransition`.
6. `confirm` ganha uma checagem: se `snapshot.captured.cents !== order.total.cents`, acrescenta a nota "Valor pago diferente do total do pedido." às notas de revisão (ASA-18). A etiqueta não é agendada.

### Aplicação: `GetCheckoutStatus` (alterado)

- O padrão do Stripe dá lugar a `PUBLIC_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/`, e a busca usa `findByPublicToken`.
- A resposta continua com `orderNumber`, `status`, `paymentStatus`, `paymentMethod` e `total` (ASA-23). Nenhum desses é dado pessoal da cliente.

### Infraestrutura: `AsaasPaymentGateway` (novo)

- **Location**: `backend/src/modules/checkout/infrastructure/asaas/asaas-payment-gateway.ts`
- **Config**: `{ apiKey, baseUrl, webhookToken, storePublicUrl, fetch?, timeouts? }`
- **`createCheckout`** envia:
  - `billingTypes` / `chargeTypes` / `installment` / `minutesToExpire` conforme ASA-01 e ASA-07;
  - `externalReference: String(orderId)`;
  - `callback.successUrl = expiredUrl = {storePublicUrl}/checkout/sucesso?pedido={token}` e `cancelUrl = {storePublicUrl}/carrinho` (ASA-20);
  - `items` = linhas com `quantity: 1` e `value` em reais (`Money.toReais()`);
  - `customerData` = `{ name, cpfCnpj, email, phone, postalCode, address, addressNumber, complement, province }`, só com dígitos em CPF, telefone e CEP.

  Tratamento das respostas:
  - 400 → `PaymentProviderRejectedError`, com os códigos de erro do Asaas na mensagem;
  - 401, 403, 5xx, timeout ou rede → `PaymentProviderUnavailableError`, com o status HTTP;
  - resposta sem `id` ou `link` → `PaymentProviderUnavailableError`.
- **`parseNotice(body, token)`**:
  - compara o token com `webhookToken` por `timingSafeEqual` sobre SHA-256 dos dois valores (mesmo tamanho); diferente → `InvalidWebhookTokenError`;
  - mapeia `CHECKOUT_PAID` → `paid`; `CHECKOUT_EXPIRED` e `CHECKOUT_CANCELED` → `closed`; `PAYMENT_REFUNDED` e `PAYMENT_PARTIALLY_REFUNDED` → `refund`; o resto → `ignored`;
  - `checkoutId` vem de `checkout.id` ou `payment.checkoutSession`, e `orderId` de `checkout.externalReference` ou `payment.externalReference`, quando for inteiro positivo.
- **`fetchPaymentSnapshot(checkoutId, customerCpf)`** chama, em paralelo, `GET /v3/payments?checkoutSession=…` e, se o pedido tem CPF, `GET /v3/customers?cpfCnpj=<só dígitos>`. Para cada cliente com `deleted !== true`, chama `GET /v3/payments?customer=<id>`. Junta as cobranças sem repetir `id` e fica só com as que têm `checkoutSession === checkoutId`. Para cada cobrança com `deleted !== true`:
  - `captured += value` se `status` ∈ `CONFIRMED`, `RECEIVED`, `RECEIVED_IN_CASH`, `REFUNDED`, `REFUND_REQUESTED`, `REFUND_IN_PROGRESS`, `CHARGEBACK_REQUESTED`, `CHARGEBACK_DISPUTE`, `AWAITING_CHARGEBACK_REVERSAL`;
  - `refunded += value` se `status === 'REFUNDED'`; senão, `refunded += Σ refunds[].value` com `status === 'DONE'`.

  Valores convertidos com `Money.fromReais`. Cada lista é paginada por `offset` enquanto `hasMore: true`, até 10 páginas; passar disso ou lista ausente → `PaymentProviderUnavailableError`.
- **Logs (ASA-34)**: só método, rota, status HTTP e `errors[].code`. A chave vai só no header. O corpo enviado nunca é logado.

### Infraestrutura: `container.ts` (alterado)

- Lê e valida:
  - `ASAAS_API_KEY`;
  - `ASAAS_ENVIRONMENT`: `sandbox` → `https://api-sandbox.asaas.com`, `production` → `https://api.asaas.com`, outro valor = ausente;
  - `ASAAS_WEBHOOK_TOKEN`: menos de 32 caracteres = ausente (ASA-40);
  - `STORE_PUBLIC_URL`: precisa começar com `https://`, senão = ausente. O Asaas recusa `http` e `localhost`, e falhar cedo evita mostrar à cliente a mensagem de "confira seus dados".
- Mantém a construção preguiçosa de hoje. Uma variável ausente lança `PaymentConfigurationError`, e o log traz o nome da variável (ASA-39).

### Interface: controller e rotas (alterado)

- **Rota:** `POST /asaas/webhook` → `pedido.asaasWebhook`, `auth: false`, sem rate limit, para não derrubar reenvios do Asaas. Sai a rota `/stripe/webhook` (ASA-37).
- **`asaasWebhook`:**
  - lê o header `asaas-access-token` e o corpo JSON já interpretado (não precisa do corpo bruto);
  - token inválido → 401 "Token do webhook inválido.";
  - configuração ausente → 500;
  - erro do Asaas durante a consulta → log e 500;
  - sucesso → 200 `{ received: true, handled, updated }`.
- **`createCheckoutSession`:**
  - `PaymentUnavailableError` → 502;
  - `PaymentConfigurationError` → 500 "Pagamento indisponível no momento.";
  - `InvalidCheckoutInputError` → 400 (já é assim).
- **`checkoutStatus`:** o parâmetro da rota vira `:token`.

### Dados: `api::pedido.pedido` (alterado)

| Campo | Mudança |
| ----- | ------- |
| `stripeCheckoutSessionId`, `stripePaymentIntentId`, `stripeCustomerId`, `stripePaymentMethod` | Removidos (ASA-38) |
| `paymentCheckoutId` | Novo: `string`, `unique` |
| `publicToken` | Novo: `string`, `unique`, `private: true` (não aparece na API REST padrão nem em `/me/pedidos`) |

`publicToken` é gerado em `StrapiOrderRepository.create` com `randomBytes(16).toString('base64url')`: 128 bits, 22 caracteres (ASA-19). O nome do campo é genérico para não repetir a renomeação numa próxima troca de processador.

### Frontend (alterado)

- `CheckoutSuccessPage` lê `useSearchParams().get('pedido')`.
- `useCheckoutStatus(token)` e `getCheckoutStatus(token)` só mudam de nome de parâmetro.
- `PaymentMethodSelector` já mostra "em até 6x sem juros" (ASA-10): só ganha teste, sem mudança de código.
- Os testes que citam `session_id` e `stripe` passam a usar `pedido`.

### Testes

- **Unitários:**
  - `reconcilePayment`: tabela de casos;
  - `HandlePaymentNotice` com um gateway fake que devolve snapshots;
  - `AsaasPaymentGateway` com `fetch` injetado: corpo enviado, mapeamento de erros, token e soma de cobranças e estornos.
- **Integração:**
  - `tests/integration/support/asaas-stub.ts` intercepta `fetch` para hosts `*.asaas.com`, como o stub do Melhor Envio;
  - `setup/stripe.ts` e `support/stripe-fake.ts` saem;
  - `setup/env.ts` troca as variáveis do Stripe pelas do Asaas;
  - `stripe-webhook-pix.int.test.ts` vira `asaas-webhook.int.test.ts`;
  - a suíte de regressão mantém os cenários.
- **Sem Stripe:** `npm uninstall stripe`, e um teste falha se `package.json` tiver `stripe` (ASA-35). Um teste de rota garante que `/api/stripe/webhook` responde igual a uma rota inexistente (ASA-37); no Strapi isso é 405 para POST.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| -------------- | -------- | ----------- |
| Asaas recusa dados (400) ao criar | Pedido cancelado; 400 | "Confira nome, CPF, celular e endereço e tente novamente." |
| Asaas fora, 5xx, timeout de 10 s ou chave recusada (401) | Pedido cancelado; log com status; 502 | "Não foi possível iniciar o pagamento. Tente novamente." |
| Variável do Asaas ausente ou inválida | Log com o nome da variável; 500 | "Pagamento indisponível no momento." |
| Webhook sem token ou com token errado | 401; nada muda | Nenhum |
| Webhook válido, consulta ao Asaas falha (timeout de 5 s) | 500; o Asaas reenvia em 30 s até 3 h | Pedido continua "confirmando" até o reenvio |
| Aviso de pago sem cobrança confirmada | 200; nada muda | Nenhum |
| Valor pago diferente do total | Pago + revisão com nota; sem etiqueta | Cliente vê "confirmado"; a loja revisa |
| Falta de estoque ao pagar | Pago + revisão (sem mudança) | Igual à feature anterior |
| Webhook repetido | UPDATE condicional não aplica de novo | Nenhum |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| ------- | -------------------- | ------ | ---------- |
| Webhook sem assinatura: quem tiver o token consegue disparar avisos | Novo controller `asaasWebhook` | Um aviso forjado poderia mudar pedido | O aviso só dispara a consulta à API; o estado vem do Asaas. Um `closed` forjado cancela um pedido não pago, e um pagamento real posterior ainda vira `paid`. |
| Asaas não aceita `localhost` nas URLs de retorno | `container.ts` (`STORE_PUBLIC_URL`) | Checkout não abre em desenvolvimento | Dev com túnel https (cloudflared) para o frontend e o backend; passo documentado no `CHECKLIST-LANCAMENTO.md` e no UAT |
| Token errado na configuração do webhook faz o Asaas receber 401; após 15 falhas a fila pausa | Painel do Asaas | Pedidos pagos não confirmam | Passo do checklist: conferir no painel que a fila está ativa depois do deploy; o log do 401 traz só "token inválido" |
| O estorno no Asaas exige autorização de ação crítica (app ou SMS) | Painel do Asaas | Estorno fica pendente e o pedido continua pago | Correto: só estorno `DONE` conta. Anotar no checklist para a dona da loja. |
| `forceMigration` do Strapi controla se colunas removidas são apagadas | `@strapi/database/dist/schema/builder.js:211` | Colunas `stripe*` podem ficar no banco | Inofensivo; o teste de integração do schema confere só os atributos do content type. No banco de dev, os pedidos de teste são apagados (decisão do spec). |
| Chave do Asaas começa com `$` | `backend/.env` | Hospedagem com expansão de variáveis cortaria a chave | O Strapi usa `dotenv` sem expansão; no deploy, colar a chave entre aspas simples. Item do checklist. |
| `generateUniqueOrderNumber` usa `Math.random` | `order-repository.ts:21` | Número previsível, já sabido | Não muda: o número não serve mais de chave pública; o token usa `crypto.randomBytes`. |
| `paymentCheckoutId` gravado depois da criação do checkout | `create-checkout.ts` (`attachCheckout`) | Se a gravação falhar, o webhook não acha o pedido pelo checkout | Busca alternativa por `externalReference = orderId` (ASA-41) |

---

## Tech Decisions

| Decision | Choice | Rationale |
| -------- | ------ | --------- |
| Como validar o webhook | Token + reconsulta das cobranças do checkout | O Asaas não tem HMAC nem GET de checkout; a lista de cobranças é a única fonte que dá para consultar |
| Webhook como aviso, não como estado | `reconcilePayment` decide pelo snapshot | Idempotente e tolera eventos fora de ordem ou perdidos |
| Alternativa descartada: cobrança direta (`POST /v3/payments`) com página própria de Pix | Não usar | Cartão exigiria checkout transparente (escopo PCI); o checkout hospedado faz Pix e cartão |
| Alternativa descartada: guardar `id` do evento para dedupe | Não usar | Reconciliar e aplicar UPDATE condicional já é idempotente; uma tabela a mais sem ganho |
| Cliente HTTP | `fetch` nativo com `AbortSignal.timeout` | Sem SDK oficial; o projeto já usa `fetch` no Melhor Envio |
| Nomes dos campos novos | `paymentCheckoutId`, `publicToken` | Genéricos; seguem AD-002 (processador substituível) |
| Timeout da consulta no webhook | 5 s | O Asaas exige resposta em até 10 s |

Decisão de projeto registrada no STATE.md como AD-007: webhook de pagamento é só um aviso; o estado do pedido vem sempre de uma consulta ao processador.
