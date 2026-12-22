# Troca do processador de pagamento: Stripe → Asaas — Especificação

## Problem Statement

O Stripe não oferece parcelamento de cartão para contas brasileiras: a API devolve `available_plans: []` para cartão brasileiro e a documentação só lista México, Japão e Mastercard Installments. O checkout promete "em até 6x sem juros", o que hoje é falso. O Asaas aceita Pix e cartão em até 6x sem juros numa página de pagamento hospedada; isso foi confirmado no sandbox em 22/12/2026.

## Goals

- [ ] A cliente paga com Pix (5% de desconto, QR válido por 30 min) ou cartão em até 6x sem juros numa página hospedada pelo Asaas
- [ ] O pedido só muda de status depois que o backend confirma o evento consultando a API do Asaas; nenhum webhook é aceito só pelo que traz no corpo
- [ ] Todas as garantias da feature `pagamento-pix-parcelado` continuam valendo: estoque e cupom aplicados uma vez, revisão quando falta estoque, estorno devolve estoque e cupom
- [ ] O Stripe sai do código: nenhuma dependência, variável de ambiente, rota ou campo de pedido com o nome dele

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Antecipação de recebíveis | Configuração da conta no painel do Asaas; não muda o código |
| Boleto, parcelado com juros, assinatura | Não pedidos |
| Checkout transparente (cartão digitado no nosso site) | Traria escopo PCI; a página hospedada resolve |
| Estorno disparado pelo admin da loja | O estorno é feito no painel do Asaas; a loja só reage ao webhook |
| E-mails de confirmação | Feature seguinte (Resend) |
| Cadastro do webhook de produção e chaves de produção | Passo do deploy, no checklist de lançamento |
| Túnel para receber webhook em desenvolvimento | Ferramenta local (cloudflared/ngrok), não código da loja |
| Migrar pedidos antigos do Stripe | A loja não foi lançada; só existem pedidos de teste locais |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Processador | Asaas para Pix e cartão; Stripe removido | Escolha da usuária após comparação de taxas (6x: ~R$ 11 no Asaas contra ~R$ 39–45 no Mercado Pago numa venda de R$ 300) | y |
| Recebimento do parcelado | Uma parcela por mês, sem antecipação | Custo zero; antecipar é opção do painel, fora do código | y |
| Desconto Pix | Mantém 5% sobre os produtos depois do cupom; frete sem desconto | Regra já aprovada e implementada no domínio | y |
| Limite de parcelas | `maxInstallmentCount: 6`, à vista e parcelado no mesmo checkout | Confirmado no sandbox: a página mostra de 1x a 6x de R$ 28,35 para R$ 170,14, sem juros | y |
| Onde a cliente escolhe Pix ou cartão | No nosso checkout, antes do redirecionamento; o checkout do Asaas recebe só a forma escolhida | O desconto Pix depende da forma; mesmo motivo da feature anterior | y |
| Validade do checkout Pix | 30 min (`minutesToExpire: 30`) | Decisão anterior; o Asaas aceita de 10 a 1440 min | y |
| Validade do checkout de cartão | 24 h (`minutesToExpire: 1440`) | Equivale ao padrão anterior do Stripe; é o máximo do Asaas | y |
| Pix pago depois que o checkout expirou | O pedido vira pago pelas regras de sempre; sem estoque, vai para revisão | Dinheiro recebido não pode ser ignorado; a documentação não garante que o QR para de funcionar junto com o checkout | y |
| Como a página de sucesso acha o pedido | O backend gera um token aleatório por pedido e o coloca nas URLs de retorno (`?pedido=<token>`) | O Asaas não acrescenta parâmetros às URLs de retorno; o número do pedido é previsível e não pode servir de chave pública | y |
| Autenticação do webhook | Token fixo no header `asaas-access-token`, comparado em tempo constante, mais consulta à API antes de aplicar o evento | O Asaas não assina o webhook (sem HMAC); consultar a API impede que um evento forjado mude um pedido | y |
| Eventos assinados no webhook | `CHECKOUT_PAID`, `CHECKOUT_EXPIRED`, `CHECKOUT_CANCELED`, `PAYMENT_REFUNDED`, `PAYMENT_PARTIALLY_REFUNDED` | Cobrem pago, expirado, cancelado e estorno; o resto é ignorado | y |
| Ligar estorno (evento de cobrança) ao pedido | Pelo `payment.checkoutSession` do evento; se faltar, pela referência externa | Confirmado no sandbox: a cobrança tem o campo `checkoutSession` e a lista de cobranças filtra por ele | y |
| Onde ficam as parcelas do cartão | Nas cobranças do cliente que o Asaas cria a cada checkout pago; o backend acha os clientes pelo CPF do pedido e fica só com as cobranças cujo `checkoutSession` é o do pedido | Confirmado no sandbox (UAT de 22/12/2026): `GET /v3/payments?checkoutSession=<id>` não devolve parcelas; `GET /v3/installments?checkoutSession=<id>` ignora o filtro e devolve os parcelamentos da conta inteira; `GET /v3/customers?cpfCnpj=` filtra (CPF inventado → 0), e `GET /v3/payments?customer=<id>` devolve só as cobranças daquele cliente, cada uma com `checkoutSession` | y |
| Cliente troca o CPF na página do Asaas | Não acontece: os dados enviados em `customerData` chegam travados | Confirmado no sandbox (UAT de 22/12/2026): e-mail, nome, CPF e celular aparecem como campos desabilitados na página do checkout | y |
| Estorno de cartão parcelado | Pedido `refunded` quando o total estornado iguala o total pago; abaixo disso, `partially_refunded` | Cartão parcelado gera uma cobrança por parcela; o pedido olha a soma | y |
| Dados da cliente no checkout | Enviados em `customerData` (nome, CPF, e-mail, celular, endereço), para a página já abrir preenchida | Confirmado no sandbox; o Asaas recusa celular fora do formato válido | y |
| Chave de API | Variável `ASAAS_API_KEY`; ambiente escolhido por `ASAAS_ENVIRONMENT` = `sandbox` ou `production` | Chave de sandbox só funciona na URL de sandbox e vice-versa | y |
| Pedidos de teste do Stripe no banco local | Descartados; os campos `stripe*` saem do schema | Não há pedido real; manter colunas mortas confunde o admin | y |
| `STORE_PUBLIC_URL` sem https | Tratada como ausente (ASA-39) | O Asaas recusa `http` e `localhost` nas URLs de retorno (confirmado no sandbox); falhar cedo evita a mensagem errada de "confira seus dados" | y |
| Teste manual (UAT) | Feito pela usuária na página do Asaas: a página tem reCAPTCHA, que não é automatizado | Regra de não contornar CAPTCHA | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Pagar com Pix pelo Asaas ⭐ MVP

**User Story**: Como cliente, quero pagar com Pix com 5% de desconto numa página segura, para pagar menos e na hora.

**Why P1**: Forma de pagamento mais usada no Brasil.

**Acceptance Criteria**:

1. ASA-01: WHEN a API de checkout recebe `paymentMethod: "pix"` THEN ela SHALL criar no Asaas um checkout com `billingTypes: ["PIX"]`, `chargeTypes: ["DETACHED"]` e `minutesToExpire: 30`.
2. ASA-02: WHEN o checkout Pix é criado THEN o valor cobrado no Asaas SHALL ser igual ao total do pedido calculado pelo domínio (produtos − cupom − 5% Pix + frete), em centavos exatos.
3. ASA-03: WHEN o checkout é criado THEN a API SHALL responder `checkoutUrl` com o link de pagamento do Asaas e o pedido SHALL ficar com status `pending_payment` e pagamento `unpaid`.
4. ASA-04: WHEN o backend confirma um `CHECKOUT_PAID` de um checkout Pix THEN o pedido SHALL ficar com status `paid` e pagamento `paid`.
5. ASA-05: WHEN o backend confirma um `CHECKOUT_EXPIRED` THEN o pedido SHALL ficar com status `canceled` e pagamento `unpaid`.
6. ASA-06: WHEN o backend confirma um `CHECKOUT_CANCELED` THEN o pedido SHALL ficar com status `canceled` e pagamento `unpaid`.

**Independent Test**: No sandbox, criar um pedido Pix, pagar o QR pela simulação do Asaas e ver o pedido pago; criar outro e cancelar o checkout pela API, vendo o pedido cancelado.

---

### P1: Pagar com cartão em até 6x sem juros ⭐ MVP

**User Story**: Como cliente, quero parcelar no cartão em até 6x sem juros, para comprar uma joia sem pagar tudo de uma vez.

**Why P1**: Motivo da troca de processador.

**Acceptance Criteria**:

1. ASA-07: WHEN a API de checkout recebe `paymentMethod: "card"` THEN ela SHALL criar no Asaas um checkout com `billingTypes: ["CREDIT_CARD"]`, `chargeTypes: ["DETACHED", "INSTALLMENT"]`, `installment.maxInstallmentCount: 6` e `minutesToExpire: 1440`.
2. ASA-08: WHEN o checkout de cartão é criado THEN o valor cobrado no Asaas SHALL ser igual ao total do pedido sem desconto Pix, em centavos exatos.
3. ASA-09: WHEN o backend confirma um `CHECKOUT_PAID` de um checkout de cartão, à vista ou parcelado THEN o pedido SHALL ficar com status `paid` e pagamento `paid`.
4. ASA-10: The checkout SHALL exibir no cartão o texto "em até 6x sem juros".

**Independent Test**: No sandbox, criar um pedido no cartão, abrir o link e ver as opções de 1x a 6x com valor total igual ao do pedido.

---

### P1: Webhook do Asaas seguro e idempotente ⭐ MVP

**User Story**: Como dona da loja, quero que só eventos verdadeiros do Asaas mudem meus pedidos, para não enviar joia sem pagamento.

**Why P1**: O webhook do Asaas não é assinado; sem essa proteção, qualquer pessoa poderia marcar um pedido como pago.

**Acceptance Criteria**:

1. ASA-11: IF a requisição ao webhook não traz o header `asaas-access-token` ou traz um valor diferente de `ASAAS_WEBHOOK_TOKEN` THEN o backend SHALL responder 401 e não alterar nenhum pedido.
2. ASA-12: The backend SHALL comparar o token do webhook em tempo constante.
3. ASA-13: WHEN um evento de checkout chega com token válido THEN o backend SHALL consultar na API do Asaas as cobranças avulsas do checkout (`GET /v3/payments?checkoutSession=<id>`) e as cobranças dos clientes do Asaas com o CPF do pedido (`GET /v3/customers?cpfCnpj=<cpf>`, depois `GET /v3/payments?customer=<id>`), contar só as cobranças cujo `checkoutSession` é o checkout do pedido, e aplicar a transição pelo que elas mostram, não pelo corpo do evento.
4. ASA-14: IF as cobranças devolvidas pela API do Asaas não confirmam o evento recebido THEN o backend SHALL responder 200 e não alterar o pedido.
5. ASA-15: WHEN o mesmo evento chega mais de uma vez THEN o estoque e o uso do cupom SHALL ser aplicados uma única vez.
6. ASA-16: WHEN chega um evento fora da lista assinada ou de um checkout sem pedido THEN o backend SHALL responder 200 sem alterar nenhum pedido.
7. ASA-17: IF a consulta à API do Asaas falhar durante o webhook THEN o backend SHALL responder 500, para o Asaas reenviar, e não alterar o pedido.
8. ASA-18: IF o valor pago informado pela API do Asaas for diferente do total do pedido THEN o pedido SHALL ficar pago e marcado `needsReview` com a nota "Valor pago diferente do total do pedido.".

**Independent Test**: Enviar ao webhook um `CHECKOUT_PAID` sem token (401), com token errado (401) e com token certo para um checkout ainda `ACTIVE` na API (200, pedido inalterado).

---

### P1: Página de sucesso com o status real ⭐ MVP

**User Story**: Como cliente, quero ver se o meu pagamento foi confirmado ao voltar do Asaas, para saber se a compra deu certo.

**Why P1**: Sem o `session_id` do Stripe, a página precisa de outra forma de achar o pedido.

**Acceptance Criteria**:

1. ASA-19: WHEN o pedido é criado THEN o backend SHALL gerar para ele um token público aleatório de ao menos 128 bits, codificado em base64url.
2. ASA-20: The checkout do Asaas SHALL ter `successUrl` e `expiredUrl` apontando para `/checkout/sucesso?pedido=<token>` e `cancelUrl` apontando para `/carrinho`.
3. ASA-21: WHEN a página de sucesso abre com `?pedido=<token>` THEN ela SHALL consultar `GET /api/checkout/status/<token>` e exibir o estado conforme as regras da feature anterior (confirmado, confirmando, não concluído).
4. ASA-22: IF o token não corresponder a nenhum pedido THEN a API de status SHALL responder 404 e a página SHALL exibir o estado "pedido não encontrado".
5. ASA-23: The API de status SHALL responder só número do pedido, status, status de pagamento, forma de pagamento e total, sem nenhum dado pessoal da cliente.
6. ASA-24: The API de status SHALL manter o limite de 60 requisições por minuto por IP.

**Independent Test**: Criar um pedido, abrir `/checkout/sucesso?pedido=<token>` e ver "Estamos confirmando seu pagamento"; abrir com um token inventado e ver "pedido não encontrado".

---

### P1: Manter as garantias do pagamento ⭐ MVP

**User Story**: Como dona da loja, quero que estoque, cupom e estorno continuem funcionando como antes, para a troca de processador não criar furos.

**Why P1**: A suíte de regressão da feature anterior protege essas regras e precisa continuar verde com o Asaas.

**Acceptance Criteria**:

1. ASA-25: WHEN um pedido é confirmado pago THEN o estoque dos itens SHALL ser baixado uma vez e o uso do cupom SHALL ser registrado uma vez.
2. ASA-26: IF faltar estoque ao confirmar o pagamento THEN o pedido SHALL ficar pago, com `stockApplied: false` e `needsReview: true`.
3. ASA-27: WHEN o backend confirma um estorno cuja soma iguala o total pago THEN o pedido SHALL ficar `refunded`, o estoque SHALL voltar se tinha sido baixado e o cupom SHALL ser liberado.
4. ASA-28: WHEN o backend confirma um estorno cuja soma é menor que o total pago THEN o pagamento do pedido SHALL ficar `partially_refunded` e o estoque SHALL continuar baixado.
5. ASA-29: IF um evento de expiração ou cancelamento chega para um pedido já pago THEN o pedido SHALL continuar pago.
6. ASA-30: WHEN um Pix é confirmado pago para um pedido já cancelado por expiração THEN o pedido SHALL ficar pago pelas mesmas regras de ASA-25 e ASA-26.
7. ASA-31: WHEN um pedido é confirmado pago sem precisar de revisão THEN o backend SHALL agendar a etiqueta do Melhor Envio.

**Independent Test**: Rodar a suíte de regressão de pagamento adaptada ao Asaas: evento duplicado, falta de estoque, cupom no limite, estorno total e parcial, expiração depois de pago.

---

### P2: Falhas do Asaas ao criar o pagamento

**User Story**: Como cliente, quero uma mensagem clara se o pagamento não puder começar, para tentar de novo.

**Why P2**: O Asaas pode estar fora do ar ou recusar os dados; o pedido não pode ficar pendurado.

**Acceptance Criteria**:

1. ASA-32: IF a API do Asaas não responder em 10 s ou responder erro 5xx ao criar o checkout THEN a API de checkout SHALL cancelar o pedido criado e responder 502 com a mensagem "Não foi possível iniciar o pagamento. Tente novamente.".
2. ASA-33: IF o Asaas recusar os dados da cliente (erro 400) THEN a API de checkout SHALL cancelar o pedido e responder 400 com a mensagem "Confira nome, CPF, celular e endereço e tente novamente.".
3. ASA-34: The backend SHALL registrar no log o status HTTP e o código de erro do Asaas, sem a chave de API, CPF, e-mail ou telefone.

**Independent Test**: Com o Asaas simulado fora do ar, tentar finalizar a compra e receber 502 com o pedido cancelado.

---

### P2: Remover o Stripe

**User Story**: Como desenvolvedora, quero o código sem restos do Stripe, para não manter duas integrações nem confundir quem ler o projeto.

**Why P2**: Código morto de pagamento é risco de segurança e de manutenção.

**Acceptance Criteria**:

1. ASA-35: The backend SHALL não depender do pacote `stripe`.
2. ASA-36: The backend SHALL não ler `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_SUCCESS_URL` nem `STRIPE_CANCEL_URL`.
3. ASA-37: The backend SHALL não expor a rota `/api/stripe/webhook`.
4. ASA-38: The content type Pedido SHALL não ter campos com prefixo `stripe`.
5. ASA-39: IF `ASAAS_API_KEY`, `ASAAS_ENVIRONMENT`, `ASAAS_WEBHOOK_TOKEN` ou `STORE_PUBLIC_URL` estiver ausente THEN o checkout SHALL responder 500 com "Pagamento indisponível no momento." e registrar no log o nome da variável ausente.
6. ASA-40: IF `ASAAS_WEBHOOK_TOKEN` tiver menos de 32 caracteres THEN o backend SHALL tratá-lo como ausente.

**Independent Test**: Buscar "stripe" no backend e no frontend (sem resultados fora do histórico do git); subir o backend sem `ASAAS_API_KEY` e ver o checkout responder 500 com a mensagem.

---

## Edge Cases

- ASA-41: IF o webhook de pagamento chegar antes de o id do checkout ser gravado no pedido THEN o backend SHALL achar o pedido pela referência externa enviada ao Asaas.
- ASA-42: WHEN a cliente volta pela `cancelUrl` THEN o carrinho SHALL continuar com os itens.
- ASA-43: IF o mesmo token público for usado em mais de 60 consultas por minuto pelo mesmo IP THEN a API de status SHALL responder 429.

---

## Implicit-Requirement Dimensions (sweep)

| Dimensão | Coberta por |
| -------- | ----------- |
| Validação de entrada e limites | ASA-02, ASA-08, ASA-18, ASA-33, ASA-40 |
| Falhas e falhas parciais | ASA-17, ASA-32, ASA-33 |
| Idempotência, reenvio, duplicados | ASA-15, ASA-16, ASA-41 |
| Autenticação e limites de uso | ASA-11, ASA-12, ASA-13, ASA-24, ASA-43 |
| Concorrência e ordem | ASA-15, ASA-29, ASA-30, ASA-41 |
| Ciclo de vida e expiração | ASA-01, ASA-05, ASA-07, ASA-30 |
| Observabilidade | ASA-34, ASA-39 |
| Falha de dependência externa | ASA-17, ASA-32 |
| Integridade das transições | ASA-04 a ASA-06, ASA-09, ASA-27 a ASA-30 |

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| ASA-01 | P1: Pagar com Pix | Execute | Verified |
| ASA-02 | P1: Pagar com Pix | Execute | Verified |
| ASA-03 | P1: Pagar com Pix | Execute | Verified |
| ASA-04 | P1: Pagar com Pix | Execute | Verified |
| ASA-05 | P1: Pagar com Pix | Execute | Verified |
| ASA-06 | P1: Pagar com Pix | Execute | Verified |
| ASA-07 | P1: Cartão em até 6x | Execute | Verified |
| ASA-08 | P1: Cartão em até 6x | Execute | Verified |
| ASA-09 | P1: Cartão em até 6x | Execute | Verified |
| ASA-10 | P1: Cartão em até 6x | Execute | Verified |
| ASA-11 | P1: Webhook seguro | Execute | Verified |
| ASA-12 | P1: Webhook seguro | Execute | Verified |
| ASA-13 | P1: Webhook seguro | Execute | Verified |
| ASA-14 | P1: Webhook seguro | Execute | Verified |
| ASA-15 | P1: Webhook seguro | Execute | Verified |
| ASA-16 | P1: Webhook seguro | Execute | Verified |
| ASA-17 | P1: Webhook seguro | Execute | Verified |
| ASA-18 | P1: Webhook seguro | Execute | Verified |
| ASA-19 | P1: Página de sucesso | Execute | Verified |
| ASA-20 | P1: Página de sucesso | Execute | Verified |
| ASA-21 | P1: Página de sucesso | Execute | Verified |
| ASA-22 | P1: Página de sucesso | Execute | Verified |
| ASA-23 | P1: Página de sucesso | Execute | Verified |
| ASA-24 | P1: Página de sucesso | Execute | Verified |
| ASA-25 | P1: Garantias do pagamento | Execute | Verified |
| ASA-26 | P1: Garantias do pagamento | Execute | Verified |
| ASA-27 | P1: Garantias do pagamento | Execute | Verified |
| ASA-28 | P1: Garantias do pagamento | Execute | Verified |
| ASA-29 | P1: Garantias do pagamento | Execute | Verified |
| ASA-30 | P1: Garantias do pagamento | Execute | Verified |
| ASA-31 | P1: Garantias do pagamento | Execute | Verified |
| ASA-32 | P2: Falhas do Asaas | Execute | Verified |
| ASA-33 | P2: Falhas do Asaas | Execute | Verified |
| ASA-34 | P2: Falhas do Asaas | Execute | Verified |
| ASA-35 | P2: Remover o Stripe | Execute | Verified |
| ASA-36 | P2: Remover o Stripe | Execute | Verified |
| ASA-37 | P2: Remover o Stripe | Execute | Verified |
| ASA-38 | P2: Remover o Stripe | Execute | Verified |
| ASA-39 | P2: Remover o Stripe | Execute | Verified |
| ASA-40 | P2: Remover o Stripe | Execute | Verified |
| ASA-41 | Edge cases | Execute | Verified |
| ASA-42 | Edge cases | Execute | Verified |
| ASA-43 | Edge cases | Execute | Verified |

**Coverage:** 43 total, 43 mapped to tasks (T1–T15), 0 unmapped

---

## Success Criteria

- [ ] Compra Pix e compra no cartão em 6x concluídas no sandbox do Asaas, com o pedido pago e o estoque baixado uma vez
- [ ] Webhook sem token ou com token errado nunca altera pedido (testes automatizados)
- [ ] Suíte de regressão de pagamento verde com o adaptador do Asaas
- [ ] Nenhuma ocorrência de "stripe" no código-fonte do backend e do frontend
