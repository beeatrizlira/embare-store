# E-mails do pedido (Resend) — Especificação

## Problem Statement

Hoje, quando um pagamento é confirmado, ninguém fica sabendo: a cliente não recebe confirmação da compra e a dona da loja só descobre o pedido novo se abrir o admin. Pedido que cai em "precisa de revisão" (sem estoque, cupom estourado, valor diferente) também fica parado até alguém olhar a lista.

## Goals

- [ ] Toda cliente com pagamento confirmado recebe um e-mail "Pedido confirmado" da Embare Pearls com o resumo da compra
- [ ] A loja recebe um aviso por e-mail de cada pedido pago, com assunto diferente quando o pedido precisa de revisão
- [ ] Falha no envio de e-mail nunca muda o resultado do pagamento, do estoque ou da etiqueta
- [ ] Nenhum e-mail sai duas vezes para o mesmo pagamento confirmado

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| E-mail de pedido enviado com código de rastreio | Marcado como [depois] no checklist |
| E-mail de pedido criado / aguardando Pix | O checkout do Asaas já mostra o QR e o prazo; não pedido |
| E-mails de cancelamento, reembolso e pagamento recusado | Não pedidos |
| Reenviar e-mail pelo admin | Não pedido |
| E-mails de conta da cliente (cadastro, recuperação de senha) | Fazem parte da feature "Conta da cliente" |
| Fila persistente com novas tentativas automáticas | Volume pequeno; a loja vê todo pedido na página "Pedidos" do admin |
| Templates editáveis pelo painel | Não pedido; textos ficam no código |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Nome da loja nos e-mails | "Embare Pearls" no remetente, nos assuntos e no texto | Decisão da dona do projeto | y |
| E-mail da cliente quando o pedido precisa de revisão | A mesma confirmação dos pedidos sem revisão, sem citar a revisão | Decisão da dona do projeto: a loja resolve e fala com a cliente se precisar reembolsar | y |
| Quando os e-mails saem | Só quando o pagamento passa para pago pela primeira vez (o mesmo ponto que dispara a etiqueta automática), depois da transação gravada | É o único ponto que roda uma vez por pagamento; antes da gravação o e-mail poderia sair para um pagamento que não foi gravado | y |
| Pagamento confirmado depois de o pedido ter sido cancelado (ASA-30) | Envia os mesmos e-mails | O pedido volta a ficar pago; a cliente pagou e a loja precisa saber | y |
| Provedor | Resend, chamado pela API HTTP com a chave em `RESEND_API_KEY` | Decisão do negócio já registrada (e-mails pelo Resend) | y |
| Remetente | Variável `EMAIL_FROM` (ex.: `Embare Pearls <pedidos@dominio>`); até o domínio estar verificado no Resend, o teste usa o remetente de teste do Resend | O domínio ainda não foi registrado; o Resend só envia de domínio verificado | y |
| Destino do aviso da loja | Variável `STORE_NOTIFICATION_EMAIL` | O endereço é da dona e muda sem deploy de código | y |
| Configuração ausente | Se faltar `RESEND_API_KEY`, `EMAIL_FROM` ou `STORE_NOTIFICATION_EMAIL`, o Strapi sobe normalmente, registra um aviso na inicialização e não envia o e-mail que depende da variável ausente | Desenvolvimento e testes rodam sem conta no Resend; pagamento não pode depender de e-mail | y |
| Falha do Resend | Uma tentativa por e-mail, com limite de 10 s; se falhar, registra erro no log e segue | Sem fila persistente (fora do escopo); repetir sem chave de idempotência poderia duplicar o e-mail | y |
| Link para a cliente | Página de status já existente: `{STORE_PUBLIC_URL}/checkout/sucesso?pedido={publicToken}` | É a única página pública do pedido enquanto "Minha conta" não existe | y |
| Link para a loja | `{STRAPI_PUBLIC_URL}/admin/pedidos/{id}` quando `STRAPI_PUBLIC_URL` (ou `PUBLIC_URL`, como o catálogo já lê) estiver configurada; sem ela, o aviso sai sem link | A variável já existe no `.env.example`; o Strapi de produção ainda não tem URL pública (item de infraestrutura do checklist) | y |
| Formato | HTML simples e versão em texto puro no mesmo e-mail, em português | Leitores de e-mail que bloqueiam HTML continuam mostrando o conteúdo | y |
| Dados pessoais | Os e-mails nunca contêm CPF nem telefone; o e-mail da cliente aparece só no aviso da loja | Mínimo de dados pessoais; a cliente já conhece os próprios dados | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Cliente recebe a confirmação do pedido ⭐ MVP

**User Story**: Como cliente, quero receber um e-mail quando meu pagamento for confirmado, para ter certeza de que a compra deu certo e saber o que comprei.

**Why P1**: É obrigatório no checklist e a cliente não tem conta para consultar o pedido.

**Acceptance Criteria**:

1. MAIL-01: WHEN o pagamento de um pedido passa para pago pela primeira vez THEN o backend SHALL enviar um e-mail ao `customerEmail` do pedido com o assunto "Pedido {orderNumber} confirmado — Embare Pearls".
2. MAIL-02: The e-mail de confirmação SHALL conter o número do pedido, cada item (nome do produto, variante quando houver, quantidade e total da linha), subtotal, desconto do cupom quando houver, desconto Pix quando houver, frete, total e forma de pagamento ("Pix" ou "Cartão de crédito").
3. MAIL-03: The e-mail de confirmação SHALL conter o endereço de entrega em linhas (nome, rua e número com complemento, bairro, cidade/UF, CEP) e o serviço de entrega com o prazo em dias úteis.
4. MAIL-04: The e-mail de confirmação SHALL conter um link para `{STORE_PUBLIC_URL}/checkout/sucesso?pedido={publicToken}` com o texto "Acompanhar pedido".
5. MAIL-05: WHEN o pagamento confirmado deixa o pedido em "precisa de revisão" THEN o backend SHALL enviar à cliente o mesmo e-mail de confirmação de MAIL-01 a MAIL-04.
6. MAIL-06: The e-mail de confirmação SHALL usar `EMAIL_FROM` como remetente.

**Independent Test**: Confirmar o pagamento de um pedido com o Resend substituído por um falso e ver um único e-mail para a cliente, com assunto, itens, valores, endereço e link.

---

### P1: Loja recebe o aviso de pedido pago ⭐ MVP

**User Story**: Como dona da loja, quero receber um e-mail a cada pedido pago, e saber pelo assunto quando ele precisa de revisão, para preparar o envio ou resolver o problema sem ficar olhando o admin.

**Why P1**: É obrigatório no checklist; pedido em revisão parado vira reclamação.

**Acceptance Criteria**:

1. MAIL-07: WHEN o pagamento de um pedido passa para pago pela primeira vez sem revisão THEN o backend SHALL enviar um e-mail a `STORE_NOTIFICATION_EMAIL` com o assunto "Novo pedido {orderNumber} — {total em R$}".
2. MAIL-08: WHEN o pagamento confirmado deixa o pedido em "precisa de revisão" THEN o backend SHALL enviar um e-mail a `STORE_NOTIFICATION_EMAIL` com o assunto "Pedido {orderNumber} precisa de revisão".
3. MAIL-09: The aviso da loja SHALL conter o número do pedido, nome e e-mail da cliente, total, forma de pagamento e cada item (nome, variante quando houver, quantidade).
4. MAIL-10: WHEN o aviso é de pedido em revisão THEN o e-mail SHALL conter o motivo da revisão gravado no pedido.
5. MAIL-11: WHERE `STRAPI_PUBLIC_URL` (ou `PUBLIC_URL`) está configurada the aviso da loja SHALL conter um link para `{STRAPI_PUBLIC_URL}/admin/pedidos/{id}` com o texto "Abrir no admin".
6. MAIL-12: IF nem `STRAPI_PUBLIC_URL` nem `PUBLIC_URL` está configurada THEN o aviso da loja SHALL sair sem o link "Abrir no admin".

**Independent Test**: Confirmar um pagamento sem estoque com o Resend falso e ver o aviso "Pedido X precisa de revisão" com o motivo; confirmar outro normal e ver "Novo pedido X — R$ ...".

---

### P1: E-mail nunca atrapalha o pagamento ⭐ MVP

**User Story**: Como dona da loja, quero que um problema no envio de e-mail não afete o pedido, para que a venda, o estoque e a etiqueta continuem certos.

**Why P1**: Pagamento e estoque são a parte crítica da loja; o e-mail é secundário.

**Acceptance Criteria**:

1. MAIL-13: The backend SHALL enviar os e-mails só depois de a confirmação do pagamento estar gravada, fora da transação do pagamento.
2. MAIL-14: IF o Resend responde erro ou não responde em 10 s THEN o backend SHALL registrar no log o pedido, o tipo de e-mail e o status HTTP (ou "sem resposta"), sem tentar de novo.
3. MAIL-15: IF o envio de um e-mail falha THEN o resultado da confirmação do pagamento, a baixa de estoque, a marcação de revisão e o agendamento da etiqueta SHALL ficar iguais aos de um envio bem-sucedido.
4. MAIL-16: IF o envio de um dos dois e-mails falha THEN o backend SHALL tentar enviar o outro mesmo assim.
5. MAIL-17: WHEN o mesmo pagamento é avisado de novo pelo webhook e o pedido já estava pago THEN o backend SHALL não enviar nenhum e-mail.
6. MAIL-18: IF falta `RESEND_API_KEY` ou `EMAIL_FROM` THEN o backend SHALL não enviar nenhum e-mail e SHALL registrar na inicialização o aviso "[email] envio desligado: falta {nome da variável}".
7. MAIL-19: IF falta só `STORE_NOTIFICATION_EMAIL` THEN o backend SHALL enviar o e-mail da cliente, não enviar o aviso da loja e registrar na inicialização o aviso "[email] aviso da loja desligado: falta STORE_NOTIFICATION_EMAIL".

**Independent Test**: Com o Resend falso respondendo 500, confirmar um pagamento e ver o pedido pago, o estoque baixado, a etiqueta agendada e uma linha de erro no log por e-mail.

---

### P1: E-mails seguros ⭐ MVP

**User Story**: Como dona da loja, quero que os e-mails não exponham dados além do necessário e não possam ser usados para injetar conteúdo, para proteger as clientes.

**Why P1**: Nome da cliente e nome do produto vêm de campos digitados; dados pessoais têm regra (LGPD).

**Acceptance Criteria**:

1. MAIL-20: The backend SHALL escapar no HTML todo texto vindo do pedido (nome da cliente, endereço, nome e variante do produto, cupom, motivo da revisão).
2. MAIL-21: The e-mails SHALL não conter CPF nem telefone.
3. MAIL-22: The logs de e-mail SHALL conter só o id do pedido, o tipo de e-mail e o resultado, sem endereço de e-mail, nome ou endereço da cliente.
4. MAIL-23: The backend SHALL nunca registrar no log a `RESEND_API_KEY`.

**Independent Test**: Confirmar um pedido cujo nome de cliente é `<b>Ana</b>` e ver no HTML o texto escapado; ler os logs e não achar e-mail, nome ou chave.

---

## Edge Cases

- MAIL-24: WHEN um item não tem variante THEN o e-mail SHALL mostrar só o nome do produto, sem separador vazio.
- MAIL-25: IF o pedido não tem motivo de revisão gravado THEN o aviso de revisão SHALL mostrar "Motivo não informado.".
- MAIL-26: IF o pedido não tem `customerEmail` THEN o backend SHALL não enviar o e-mail da cliente, SHALL registrar no log "[email] pedido {id}: confirmação sem destinatário" e SHALL enviar o aviso da loja.
- MAIL-27: The valores em dinheiro dos e-mails SHALL usar o formato `R$ 1.234,56`.

---

## Implicit-Requirement Dimensions (sweep)

| Dimensão | Coberta por |
| -------- | ----------- |
| Input validation & bounds | MAIL-20 (escape), MAIL-24, MAIL-26 |
| Failure / partial-failure states | MAIL-14, MAIL-15, MAIL-16 |
| Idempotency / retry / duplicate handling | MAIL-17; sem nova tentativa (MAIL-14) |
| Auth boundaries & rate limits | N/A because os e-mails são disparados só pelo backend, sem rota nova |
| Concurrency / ordering | MAIL-13, MAIL-17 (o disparo depende da transição única para pago) |
| Data lifecycle / expiry | N/A because nada novo é gravado |
| Observability | MAIL-14, MAIL-18, MAIL-19, MAIL-22, MAIL-26 |
| External-dependency failure | MAIL-14, MAIL-15, MAIL-16, MAIL-18 |
| State-transition integrity | MAIL-01, MAIL-07, MAIL-17 (só na primeira passagem para pago) |

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| MAIL-01 | P1: Confirmação da cliente | Execute | Verified |
| MAIL-02 | P1: Confirmação da cliente | Execute | Verified |
| MAIL-03 | P1: Confirmação da cliente | Execute | Verified |
| MAIL-04 | P1: Confirmação da cliente | Execute | Verified |
| MAIL-05 | P1: Confirmação da cliente | Execute | Verified |
| MAIL-06 | P1: Confirmação da cliente | Execute | Verified |
| MAIL-07 | P1: Aviso da loja | Execute | Verified |
| MAIL-08 | P1: Aviso da loja | Execute | Verified |
| MAIL-09 | P1: Aviso da loja | Execute | Verified |
| MAIL-10 | P1: Aviso da loja | Execute | Verified |
| MAIL-11 | P1: Aviso da loja | Execute | Verified |
| MAIL-12 | P1: Aviso da loja | Execute | Verified |
| MAIL-13 | P1: E-mail não atrapalha | Execute | Verified |
| MAIL-14 | P1: E-mail não atrapalha | Execute | Verified |
| MAIL-15 | P1: E-mail não atrapalha | Execute | Verified |
| MAIL-16 | P1: E-mail não atrapalha | Execute | Verified |
| MAIL-17 | P1: E-mail não atrapalha | Execute | Verified |
| MAIL-18 | P1: E-mail não atrapalha | Execute | Verified |
| MAIL-19 | P1: E-mail não atrapalha | Execute | Verified |
| MAIL-20 | P1: E-mails seguros | Execute | Verified |
| MAIL-21 | P1: E-mails seguros | Execute | Verified |
| MAIL-22 | P1: E-mails seguros | Execute | Verified |
| MAIL-23 | P1: E-mails seguros | Execute | Verified |
| MAIL-24 | Edge cases | Execute | Verified |
| MAIL-25 | Edge cases | Execute | Verified |
| MAIL-26 | Edge cases | Execute | Verified |
| MAIL-27 | Edge cases | Execute | Verified |

**Coverage:** 27 total, 0 mapped to tasks, 27 unmapped ⚠️

---

## Success Criteria

- [ ] No sandbox do Asaas, um Pix pago gera exatamente um e-mail para a cliente e um para a loja (conferido na caixa de entrada)
- [ ] Com o Resend fora do ar, o pagamento é confirmado, o estoque baixa e a etiqueta é agendada (teste de integração)
- [ ] Webhook repetido do mesmo pagamento não gera e-mail novo (teste de integração)
