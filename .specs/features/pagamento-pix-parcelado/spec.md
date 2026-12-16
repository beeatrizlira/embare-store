# Pagamento com Pix e cartão parcelado — Especificação

## Problem Statement

O checkout aceita só cartão à vista. Em joias, a cliente brasileira espera Pix (com desconto) e cartão parcelado. Depois de pagar, a página de sucesso mostra sempre "pagamento confirmado", mesmo quando o pagamento ainda não foi confirmado ou falhou.

## Goals

- [ ] A cliente escolhe entre Pix (5% de desconto) e cartão (até 6x sem juros) antes de ir ao Stripe
- [ ] Todo valor cobrado é calculado no servidor; nenhum total ou desconto vem do navegador
- [ ] A página de sucesso mostra o status real do pedido (pago, pendente, não concluído)
- [ ] As regras de cálculo e as transições de status ficam em código de domínio puro, coberto por testes automatizados escritos antes da implementação

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| E-mails de confirmação | Feature seguinte (e-mails com Resend) |
| Login e "Minha conta" | Feature própria (contas de cliente) |
| Reserva de estoque durante o Pix pendente | Decisão: não reservar; pedido sem estoque vai para revisão |
| Boleto, Pix Automático, parcelado com juros | Não pedidos |
| Trocar a forma de pagamento depois de criado o pedido | A cliente volta ao carrinho e cria outro checkout |
| Refatorar todo o backend para a nova arquitetura | Só o fluxo de checkout e pagamento migra nesta feature |
| Campo de cupom no frontend | Não existe hoje; o backend já aceita `couponCode` |
| CI (GitHub Actions) | Os comandos de teste ficam prontos; a automação é item do checklist |
| Painel de pedidos no admin | Feature própria |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Onde a cliente escolhe a forma de pagamento | No nosso checkout, antes do redirecionamento | O preço da sessão Stripe é fixo; o desconto Pix só é seguro se o servidor souber a forma antes | y |
| Base do desconto Pix | 5% sobre os produtos depois do cupom; frete sem desconto | Prática comum; frete é custo repassado | n |
| Cupom e desconto Pix juntos | Acumulam: primeiro o cupom, depois 5% sobre o restante | Comportamento mais previsível para a cliente | n |
| Arredondamento | Centavos, meio para cima, sobre o valor em centavos | Mesmo critério já usado no checkout | y |
| Limite de 6x sem juros | Parcelamento habilitado na sessão; máximo e "sem juros" configurados no painel do Stripe | A documentação pública do Stripe não detalha parcelamento no Brasil; confirmar em modo de teste antes do lançamento | n |
| Validade da sessão Stripe do Pix | 31 minutos (1860 s); QR válido por 30 min | O Stripe exige ao menos 30 min pelo relógio dele; 1 min de folga evita recusa por diferença de relógio | y |
| QR gerado perto do fim da sessão | A sessão expira em 31 min mesmo com QR mais recente; o pedido é cancelado | O QR conta a partir do clique em pagar; caso raro, a cliente refaz o checkout | n |
| Prévia do desconto no frontend | Calculada só sobre o subtotal, sem cupom | O frontend não tem campo de cupom; o valor oficial é o do servidor e aparece no Stripe | y |
| Webhooks do Stripe | Ativar `checkout.session.async_payment_succeeded` e `async_payment_failed` no painel | Sem eles o Pix pago não confirma | n |
| Validade da sessão de cartão | Padrão do Stripe (24 h) | Sem motivo para mudar | y |
| Consulta de status sem login | Pelo `session_id` do Stripe, que não é adivinhável, e sem dados pessoais na resposta | A página de sucesso precisa funcionar para quem compra sem login | y |
| Ritmo da página de sucesso | Consulta a cada 3 s por até 60 s | O webhook costuma chegar em segundos | y |
| IOF do Pix (`amount_includes_iof`) | Não configurar | Aplica-se a pagamento internacional; a loja é brasileira | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Escolher a forma de pagamento ⭐ MVP

**User Story**: Como cliente, quero escolher entre Pix e cartão e ver o total de cada um, para pagar do jeito que preferir.

**Why P1**: Sem a escolha no nosso checkout não há desconto Pix seguro.

**Acceptance Criteria**:

1. PAY-01: WHEN a cliente chega à etapa de pagamento THEN o checkout SHALL exibir as opções "Pix" e "Cartão de crédito", cada uma com o seu total.
2. PAY-02: WHEN a cliente seleciona "Pix" THEN o checkout SHALL exibir o desconto Pix e o total com desconto, calculados pela regra de PAY-05.
3. PAY-03: WHILE nenhuma forma de pagamento estiver selecionada o checkout SHALL manter o botão "Ir para pagamento" desabilitado.
4. PAY-04: IF a API de checkout receber `paymentMethod` ausente ou diferente de "pix" e "card" THEN ela SHALL responder 400 com a mensagem "Escolha a forma de pagamento.".

**Independent Test**: Montar o carrinho, preencher dados e frete, alternar entre Pix e cartão e ver os dois totais; enviar `paymentMethod: "boleto"` para a API e receber 400.

---

### P1: Pagar com Pix ⭐ MVP

**User Story**: Como cliente, quero pagar com Pix com 5% de desconto, para pagar menos e na hora.

**Why P1**: Forma de pagamento mais usada no Brasil.

**Acceptance Criteria**:

1. PAY-05: WHEN um checkout é criado com `paymentMethod` "pix" THEN o servidor SHALL calcular `descontoPix = round(5% × (subtotal − descontoCupom))` em centavos e `total = subtotal − descontoCupom − descontoPix + frete`.
2. PAY-06: WHEN um checkout é criado com "pix" THEN o servidor SHALL criar a sessão Stripe aceitando somente Pix.
3. PAY-07: WHEN um checkout é criado com "pix" THEN a sessão Stripe SHALL ter validade do QR de 1800 segundos e expiração da sessão em 1860 segundos.
4. PAY-08: The pedido SHALL registrar `paymentMethod` e `pixDiscount` (em reais, 0 para cartão).
5. PAY-09: IF a requisição de checkout trouxer campos de total, desconto ou preço THEN o servidor SHALL ignorá-los.
6. PAY-10: WHEN o Stripe enviar `checkout.session.completed` com `payment_status` "unpaid" THEN o pedido SHALL continuar com status "pending_payment".
7. PAY-11: WHEN o Stripe enviar `checkout.session.completed` com `payment_status` "unpaid" THEN o servidor SHALL manter o estoque inalterado.
8. PAY-12: WHEN o Stripe enviar `checkout.session.async_payment_succeeded` THEN o servidor SHALL confirmar o pagamento com as mesmas regras do cartão: estoque, cupom e revisão.
9. PAY-13: WHEN o Stripe enviar `checkout.session.async_payment_failed` para pedido não pago THEN o pedido SHALL passar para "payment_failed".
10. PAY-14: WHEN o Stripe enviar `checkout.session.expired` para pedido não pago THEN o pedido SHALL passar para "canceled".

**Independent Test**: Criar checkout Pix de R$ 200 em produtos com cupom de R$ 20 e frete de R$ 15: desconto Pix R$ 9,00 e total R$ 186,00; sessão só com Pix e validade 1800 s.

---

### P1: Pagar com cartão parcelado ⭐ MVP

**User Story**: Como cliente, quero parcelar no cartão sem juros, para comprar uma peça de valor maior.

**Why P1**: Parcelamento é decisivo na compra de joias.

**Acceptance Criteria**:

1. PAY-15: WHEN um checkout é criado com `paymentMethod` "card" THEN o servidor SHALL criar a sessão Stripe aceitando somente cartão, com parcelamento habilitado.
2. PAY-16: WHEN um checkout é criado com "card" THEN o servidor SHALL calcular `total = subtotal − descontoCupom + frete`, sem desconto Pix.

**Independent Test**: Criar checkout com cartão e conferir a sessão com `payment_method_types: ["card"]` e `installments.enabled: true`; no Stripe em modo de teste, ver as opções de parcela.

---

### P1: Ver o status real depois de pagar ⭐ MVP

**User Story**: Como cliente, quero ver se meu pagamento foi confirmado, para saber se o pedido está garantido.

**Why P1**: Hoje a página afirma que pagou mesmo sem confirmação.

**Acceptance Criteria**:

1. PAY-17: WHEN a cliente abre `/checkout/sucesso?session_id=X` THEN a página SHALL consultar `GET /api/checkout/status/X` e exibir o número do pedido.
2. PAY-18: WHILE o pedido estiver com `paymentStatus` "unpaid" e `status` "pending_payment" a página SHALL consultar o status a cada 3 segundos, por no máximo 60 segundos, exibindo "Estamos confirmando seu pagamento".
3. PAY-19: WHEN o pedido estiver com `paymentStatus` "paid" ou "partially_refunded" THEN a página SHALL exibir "Pedido confirmado" com o número do pedido.
4. PAY-20: WHEN a página exibir "Pedido confirmado" THEN ela SHALL esvaziar o carrinho.
5. PAY-21: IF o pedido não estiver em nenhum dos estados de PAY-18 e PAY-19 THEN a página SHALL exibir "Pagamento não concluído" com link para o carrinho, sem esvaziar o carrinho.
6. PAY-22: IF o pagamento continuar pendente depois de 60 segundos THEN a página SHALL exibir "Ainda não recebemos a confirmação do pagamento. Se você já pagou, aguarde alguns minutos e atualize a página."
7. PAY-23: IF o `session_id` estiver ausente, fora do formato `cs_test_…`/`cs_live_…` ou não corresponder a um pedido THEN a API SHALL responder 404.
8. PAY-24: WHEN a API de status responder 404 THEN a página SHALL exibir "Não encontramos este pedido."
9. PAY-25: The API de status SHALL retornar somente `orderNumber`, `status`, `paymentStatus`, `paymentMethod` e `total`.
10. PAY-26: The página SHALL exibir o texto de cada estado dentro de uma região com `role="status"` e `aria-live="polite"`, para leitores de tela anunciarem a mudança.

**Independent Test**: Abrir a página com o `session_id` de um pedido pendente, disparar o webhook de pagamento e ver a mensagem mudar para "Pedido confirmado" em até 3 s.

---

### P1: Manter as garantias atuais do pagamento ⭐ MVP

**User Story**: Como dona da loja, quero que a mudança de arquitetura preserve o que já foi corrigido, para não vender sem estoque nem contar cupom duas vezes.

**Why P1**: O fluxo de pagamento migra de lugar; estas garantias foram verificadas e não podem regredir.

**Acceptance Criteria**:

1. PAY-31: IF o Stripe enviar o mesmo evento de pagamento confirmado mais de uma vez THEN o servidor SHALL baixar o estoque e contar o cupom uma única vez.
2. PAY-32: IF o pagamento for confirmado sem estoque suficiente THEN o pedido SHALL ficar com `paymentStatus` "paid", `needsReview` verdadeiro, `stockApplied` falso e estoque inalterado.
3. PAY-33: IF o pagamento for confirmado com cupom acima do limite de uso THEN o pedido SHALL ficar com `needsReview` verdadeiro.
4. PAY-34: WHEN o Stripe enviar reembolso total de pedido pago THEN o servidor SHALL devolver o estoque somente se `stockApplied` for verdadeiro e SHALL liberar um uso do cupom.
5. PAY-35: WHEN o Stripe enviar reembolso parcial de pedido pago THEN o pedido SHALL passar para `paymentStatus` "partially_refunded" sem alterar o estoque.
6. PAY-36: IF o Stripe enviar falha ou expiração para pedido já pago THEN o servidor SHALL manter o pedido como pago.
7. PAY-37: WHEN um pagamento for confirmado sem necessidade de revisão THEN o servidor SHALL agendar a geração da etiqueta de frete.

**Independent Test**: A suíte de integração de regressão passa antes e depois da migração.

---

## Edge Cases

- PAY-27: IF a criação da sessão no Stripe falhar THEN o servidor SHALL marcar o pedido como "canceled" e responder 500 com a mensagem "Não foi possível iniciar o pagamento agora.".
- PAY-28: IF a API de status receber mais de 60 requisições por minuto do mesmo IP THEN ela SHALL responder 429.
- PAY-29: WHEN o cupom zerar o valor dos produtos THEN o desconto Pix SHALL ser 0.
- PAY-30: IF o total final for menor ou igual a zero THEN a API de checkout SHALL responder 400 com a mensagem "Total do pedido deve ser maior que zero.".

---

## Implicit-Requirement Dimensions

| Dimension | Coverage |
| --------- | -------- |
| Input validation & bounds | PAY-04, PAY-09, PAY-23, PAY-30; limites de carrinho já existentes |
| Failure / partial-failure states | PAY-27, PAY-21, PAY-22 |
| Idempotency / retry / duplicate handling | PAY-12 reutiliza a confirmação atômica existente (um pagamento aplicado uma vez) |
| Auth boundaries & rate limits | PAY-25 (sem dados pessoais), PAY-28; checkout segue com 10/min |
| Concurrency / ordering | PAY-12 reutiliza a transição atômica existente; eventos fora de ordem não rebaixam pedido pago |
| Data lifecycle / expiry | PAY-07, PAY-14 |
| Observability | PAY-27 registra o erro com o id do pedido, sem dados pessoais |
| External-dependency failure | PAY-27; a API de status lê só o banco, nunca o Stripe |
| State-transition integrity | PAY-10, PAY-13, PAY-14, PAY-36; tabela de transições no design |

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| PAY-01 | P1: Escolher a forma de pagamento | Execute | Implementing |
| PAY-02 | P1: Escolher a forma de pagamento | Execute | Implementing |
| PAY-03 | P1: Escolher a forma de pagamento | Execute | Implementing |
| PAY-04 | P1: Escolher a forma de pagamento | Execute | Implementing |
| PAY-05 | P1: Pagar com Pix | Execute | Implementing |
| PAY-06 | P1: Pagar com Pix | Execute | Implementing |
| PAY-07 | P1: Pagar com Pix | Execute | Implementing |
| PAY-08 | P1: Pagar com Pix | Execute | Implementing |
| PAY-09 | P1: Pagar com Pix | Execute | Implementing |
| PAY-10 | P1: Pagar com Pix | Execute | Implementing |
| PAY-11 | P1: Pagar com Pix | Execute | Implementing |
| PAY-12 | P1: Pagar com Pix | Execute | Implementing |
| PAY-13 | P1: Pagar com Pix | Execute | Implementing |
| PAY-14 | P1: Pagar com Pix | Execute | Implementing |
| PAY-15 | P1: Pagar com cartão parcelado | Execute | Implementing |
| PAY-16 | P1: Pagar com cartão parcelado | Execute | Implementing |
| PAY-17 | P1: Ver o status real depois de pagar | Execute | Implementing |
| PAY-18 | P1: Ver o status real depois de pagar | Execute | Implementing |
| PAY-19 | P1: Ver o status real depois de pagar | Execute | Implementing |
| PAY-20 | P1: Ver o status real depois de pagar | Execute | Implementing |
| PAY-21 | P1: Ver o status real depois de pagar | Execute | Implementing |
| PAY-22 | P1: Ver o status real depois de pagar | Execute | Implementing |
| PAY-23 | P1: Ver o status real depois de pagar | Execute | Implementing |
| PAY-24 | P1: Ver o status real depois de pagar | Execute | Implementing |
| PAY-25 | P1: Ver o status real depois de pagar | Execute | Implementing |
| PAY-26 | P1: Ver o status real depois de pagar | Execute | Implementing |
| PAY-27 | Edge case | Execute | Implementing |
| PAY-28 | Edge case | Execute | Implementing |
| PAY-29 | Edge case | Execute | Implementing |
| PAY-30 | Edge case | Execute | Implementing |
| PAY-31 | P1: Manter as garantias atuais do pagamento | Execute | Implementing |
| PAY-32 | P1: Manter as garantias atuais do pagamento | Execute | Implementing |
| PAY-33 | P1: Manter as garantias atuais do pagamento | Execute | Implementing |
| PAY-34 | P1: Manter as garantias atuais do pagamento | Execute | Implementing |
| PAY-35 | P1: Manter as garantias atuais do pagamento | Execute | Implementing |
| PAY-36 | P1: Manter as garantias atuais do pagamento | Execute | Implementing |
| PAY-37 | P1: Manter as garantias atuais do pagamento | Execute | Implementing |

**Coverage:** 37 total, 37 mapped to tasks (see tasks.md), 0 unmapped

---

## Success Criteria

- [ ] Uma compra Pix e uma compra no cartão parcelado concluídas em modo de teste do Stripe, com pedido, estoque e status corretos
- [ ] Nenhum valor cobrado depende de campo enviado pelo navegador
- [ ] Todos os 37 requisitos têm teste automatizado, e o Verifier confirma que os testes falham quando a regra é quebrada
