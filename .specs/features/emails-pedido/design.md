# E-mails do pedido — Design

**Spec**: `.specs/features/emails-pedido/spec.md`
**Status**: Approved

---

## Architecture Overview

Um módulo novo, `backend/src/modules/order-emails`, monta e envia os dois e-mails. O checkout só avisa "pedido pago" por uma porta nova, do mesmo jeito que já agenda a etiqueta: depois da transação gravada, em segundo plano, sem esperar o resultado (AD-010).

```mermaid
graph TD
    W[Webhook Asaas] --> H[HandlePaymentNotice.confirm]
    H -->|transição para pago gravada| R{revisão?}
    R -->|sim| F[flagForReview]
    R -->|não| L[LabelScheduler.schedule]
    F --> N[OrderPaidNotifier.orderPaid]
    L --> N
    N -->|setImmediate| S[SendOrderPaidEmails.execute]
    S --> SRC[OrderEmailSource.find]
    S --> C[buildCustomerConfirmation]
    S --> ST[buildStoreNotice]
    S --> E[EmailSender.send → Resend]
```

## Code Reuse Analysis

| Component | Location | How to Use |
| --------- | -------- | ---------- |
| Agendamento em segundo plano | `src/modules/checkout/infrastructure/strapi/label-scheduler.ts` | Mesmo padrão (`setImmediate` + `catch` com log) para o notificador |
| Leitura do pedido | `src/modules/orders/infrastructure/strapi/admin-order-repository.ts` (`findById`) | A fonte dos e-mails reaproveita o `OrderRecord` e lê só o `publicToken` à parte |
| Endereço em linhas sem CPF e telefone | `src/modules/orders/domain/shipping-address.ts` (`formatAddressLines`) | Usado nos dois e-mails |
| URL pública do Strapi | `resolvePublicAssetBaseUrl` em `checkout/infrastructure/strapi/catalog.ts` | Mesma regra (`STRAPI_PUBLIC_URL` ou `PUBLIC_URL`) para o link do admin |
| Stub de serviço externo nos testes | `tests/integration/support/melhor-envio-stub.ts` | Stub do Resend interceptando `fetch` pelo host `api.resend.com` |
| Captura de logs | `tests/integration/support/logs.ts` (`captureLogs`, `expectNoPersonalData`) | MAIL-22 nos testes de integração |

### Integration Points

| System | Integration Method |
| ------ | ------------------ |
| `HandlePaymentNotice` | Nova dependência `notifier: OrderPaidNotifier`, chamada nos dois caminhos de sucesso de `confirm()` |
| Resend | `POST https://api.resend.com/emails` com `Authorization: Bearer`, JSON `{ from, to, subject, html, text }`, limite de 10 s |
| `src/index.ts` `bootstrap` | Registra os avisos de configuração (MAIL-18, MAIL-19) |

## Components

### Formatação (`domain/email-format.ts`)
- `escapeHtml(text: string): string` (MAIL-20)
- `formatMoney(reais: number): string` → `R$ 1.234,56` com espaço comum (MAIL-27)
- `itemLabel(name, variant)` → `Nome — Variante` ou só `Nome` (MAIL-24)
- `paymentMethodLabel(method)` → "Pix" / "Cartão de crédito"

### Conteúdo (`domain/customer-confirmation.ts`, `domain/store-notice.ts`)
- `buildCustomerConfirmation(order: OrderEmailData, links: { statusUrl: string }): EmailContent`
- `buildStoreNotice(order: OrderEmailData, links: { adminUrl: string | null }): EmailContent`
- `EmailContent = { subject: string; html: string; text: string }`; funções puras, sem Strapi nem `process.env`

### Caso de uso (`application/send-order-paid-emails.ts`)
- `SendOrderPaidEmails.execute(orderId: number): Promise<void>`
- Portas (`application/ports.ts`): `OrderEmailSource.find(id): Promise<OrderEmailData | null>`, `EmailSender.send(message: EmailMessage): Promise<void>`, `Logger`
- Config injetada: `{ from, storeEmail: string | null, storePublicUrl, strapiPublicUrl: string | null }`
- Envia a confirmação e o aviso de forma independente; cada falha vira uma linha de log (MAIL-14, MAIL-16)

### Adaptador Resend (`infrastructure/resend/resend-email-sender.ts`)
- `ResendEmailSender.send(message)`; lança `EmailSendError(httpStatus: number | null)` em resposta não-OK, timeout ou falha de rede; a mensagem do erro nunca inclui a chave nem o corpo enviado

### Fonte Strapi (`infrastructure/strapi/order-email-source.ts`)
- `StrapiOrderEmailSource.find(id)`: `StrapiAdminOrderRepository.findById` + `publicToken` do mesmo pedido

### Container (`infrastructure/container.ts`)
- `readEmailConfig(env)`, `emailConfigWarnings(env): string[]`, `buildOrderEmailsModule(strapi, env)` → `{ sendOrderPaidEmails } | null` (null quando falta `RESEND_API_KEY` ou `EMAIL_FROM`)

### Notificador no checkout (`checkout/infrastructure/strapi/order-paid-notifier.ts`)
- `StrapiOrderPaidNotifier.orderPaid(orderId)`: `setImmediate` → `buildOrderEmailsModule(strapi)?.sendOrderPaidEmails.execute(id)`, com `catch` que registra só o id

## Data Models

```typescript
interface OrderEmailData {
  id: number;
  orderNumber: string;
  publicToken: string;
  customerName: string | null;
  customerEmail: string | null;
  paymentMethod: 'pix' | 'card' | null;
  items: Array<{ productName: string; variantDescription: string | null; quantity: number; lineTotal: number }>;
  subtotal: number;
  couponCode: string | null;
  couponDiscount: number;
  pixDiscount: number;
  shippingTotal: number;
  total: number;
  shippingService: string | null;
  shippingCarrier: string | null;
  shippingDeadline: number | null;
  addressLines: string[];
  needsReview: boolean;
  reviewReason: string | null;
}

interface EmailMessage { to: string; from: string; subject: string; html: string; text: string }
```

Nenhum campo novo no banco.

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| -------------- | -------- | ----------- |
| Resend responde não-OK | `EmailSendError(status)`; log `[email] pedido {id}: falha ao enviar {tipo} (Resend HTTP {status})` | Cliente ou loja fica sem aquele e-mail; o pedido segue normal |
| Resend não responde em 10 s ou rede cai | `EmailSendError(null)`; log com "sem resposta" | Igual acima |
| Pedido some entre o pagamento e o envio | `find` devolve null; log `[email] pedido {id}: não encontrado` e nada é enviado | Nenhum |
| Falta `RESEND_API_KEY` ou `EMAIL_FROM` | Módulo devolve null; aviso na inicialização | Nenhum e-mail sai |
| Falta `STORE_NOTIFICATION_EMAIL` | Só o aviso da loja é pulado; aviso na inicialização | Loja sem aviso por e-mail |
| Erro inesperado dentro do caso de uso | `catch` do notificador registra `[email] pedido {id}: erro inesperado` | Nenhum no pagamento |

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| ------- | -------------------- | ------ | ---------- |
| Envio em segundo plano não sobrevive a um restart no meio | `label-scheduler.ts:11` (mesmo padrão) | E-mail perdido se o Strapi reiniciar no milissegundo do envio | Aceito na spec (sem fila); a loja vê o pedido na página "Pedidos" |
| `notes` guarda o motivo com a data no começo de cada linha | `checkout/infrastructure/strapi/order-repository.ts:177` | O aviso mostra `[2026-12-28T…Z] motivo` | O e-mail mostra o texto gravado, escapado; formatar a data fica fora do escopo |
| O plugin de e-mail do Strapi continua sem provedor | `config/plugins.ts` | A recuperação de senha da conta da cliente vai precisar dele | Fica para a feature "Conta da cliente" (SMTP do Resend ou provedor do plugin); este módulo não depende dele |

## Tech Decisions

| Decision | Choice | Rationale |
| -------- | ------ | --------- |
| Como falar com o Resend | `fetch` direto na API HTTP, sem SDK e sem o plugin de e-mail do Strapi | Mesmo padrão do Asaas e do Melhor Envio; controle do timeout de 10 s; o domínio não depende do Strapi (AD-002) |
| Onde montar o conteúdo | Funções puras no `domain` do módulo novo | Testáveis sem banco; escape e formato num lugar só |
| Quando ler a configuração | A cada envio, do `process.env` | Igual ao checkout; os testes de integração ligam e desligam o envio por variável |
