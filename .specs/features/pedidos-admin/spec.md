# Gestão de pedidos no admin do Strapi — Especificação

## Problem Statement

A dona da loja vai operar os pedidos sozinha e não é técnica. Hoje ela só tem a lista genérica do Content Manager, que mostra campos crus em inglês, deixa editar qualquer campo (inclusive status de pagamento) e não diz o que fazer com um pedido. Quando a etiqueta do Melhor Envio falha, o erro fica só no log e não existe como tentar de novo sem risco de comprar a etiqueta duas vezes.

## Goals

- [ ] A dona encontra qualquer pedido pelo número, nome ou e-mail e vê na lista o que precisa de atenção, sem abrir o Content Manager
- [ ] Toda mudança de status feita pelo admin passa por regra do domínio e por `UPDATE` condicional; duas abas nunca deixam o pedido num estado inválido
- [ ] Gerar a etiqueta de novo nunca compra uma segunda etiqueta para o mesmo pedido
- [ ] Nenhuma resposta do admin expõe `publicToken`, CPF ou telefone da cliente

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Reembolso pelo admin | O reembolso é feito no painel do Asaas; o pedido muda sozinho pelo webhook (AD-007) |
| Rastreio automático (preencher o código pelo Melhor Envio, acompanhar a entrega) | Decidido fora do escopo |
| E-mails para a cliente | Feature seguinte (Resend) |
| Ação "Em preparação" (status `processing`) | Não pedida; o status continua aceito nas regras porque já existe no schema |
| Editar itens, valores ou endereço do pedido | Mudaria valores já cobrados; não pedido |
| Cancelar o checkout no Asaas ao cancelar o pedido | Não pedido; o comportamento de pagamento tardio já é coberto por ASA-30 |
| Esconder ou trancar a lista crua de Pedidos no Content Manager | Não pedido; fica para uma decisão de permissões |
| Testes de interface com navegador (E2E) | Decidido fora do escopo; a lógica da página tem teste unitário |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Onde fica a página | Item "Pedidos" no menu do admin, registrado em `src/admin/app.tsx` com `app.addMenuLink`, com lista e detalhe na mesma rota | Decisão do escopo: página própria, não só o Content Manager | y |
| Como as rotas de admin são registradas | `strapi.server.routes({ type: 'admin', prefix: '/pedidos-admin', ... })` no `register` de `src/index.ts`, com handlers do módulo `orders` | O Strapi 5 força `type: 'content-api'` em rotas de `src/api` (`register-routes.js`); criar um plugin local exigiria build próprio | y |
| Quem pode usar | Admin autenticada com permissão do Content Manager sobre Pedido: leitura para lista e detalhe, edição para as ações | Usa o RBAC que o Strapi já tem; uma editora sem acesso a pedidos não vê dados de clientes | y |
| Motivo da revisão | Vem do campo `notes`, onde `HandlePaymentNotice.flagForReview` grava o motivo com data; sem nota, a página mostra "Motivo não informado." | O escopo falava em `metadata`, mas o código grava o motivo em `notes`; `metadata` nunca recebe motivo | y |
| Quem revisou | Campos novos `reviewedAt` (data) e `reviewedBy` (texto: nome e sobrenome da admin, ou o e-mail se não houver nome) | O escopo autoriza campo novo; texto sobrevive à remoção da usuária admin | y |
| Código de rastreio | Tira os espaços das pontas antes de validar e gravar; vazio é recusado; limite de 64 caracteres | Colar com espaço no fim é comum; limite cobre todos os formatos de transportadora com folga | y |
| Valores em dinheiro | A API do admin responde em reais (número decimal), como os outros endpoints; a página formata em `R$ 1.234,56` | AD-003: decimal em reais só na persistência e na resposta HTTP; o módulo não faz conta com dinheiro | y |
| Endereço na tela | Nome, rua e número (com complemento), bairro, cidade/UF e CEP, em linhas; sem CPF e sem telefone | O escopo pede só o endereço formatado e respostas com o mínimo de dados pessoais | y |
| Retomar a etiqueta | Antes de comprar, o backend consulta o pedido no Melhor Envio (`GET /api/v2/me/orders/{id}`) e decide pelo que ele devolve (`paid_at`, `generated_at`, `canceled_at`, `expired_at`), nunca só pelo que está gravado no pedido | Gravar "comprado" no banco depois da compra deixa uma janela em que a compra aconteceu e o registro não; mesma lógica de AD-007 | y |
| Carrinho que o Melhor Envio diz não existir (404) | Cria um carrinho novo e segue | Um pedido inexistente no Melhor Envio não pode ter sido comprado | y |
| Carrinho cancelado ou expirado no Melhor Envio | Recusa e orienta a gerar pelo painel do Melhor Envio | Comprar de novo automaticamente seria uma segunda compra que a dona não pediu | y |
| Trava da etiqueta | Campo novo `melhor_envio_lock_at`; a geração só começa se o campo está vazio ou tem mais de 5 minutos; é limpo ao terminar, com sucesso ou erro | O sentinela antigo `melhor_envio_cart_id = 'gerando'` não distingue geração em andamento de processo que caiu; 5 min cobre as 5 chamadas de até 15 s | y |
| Etiqueta automática depois do pagamento | `createLabelForOrder` passa a usar o mesmo caso de uso e a mesma trava | Se os dois fluxos tivessem travas diferentes, a automática e a manual poderiam comprar duas vezes | y |
| Pedido com `melhor_envio_cart_id = 'gerando'` (gravado pelo código antigo) | Tratado como pedido sem carrinho | Carrinho não é compra; um carrinho duplicado no Melhor Envio não cobra nada | y |
| Nome do botão da etiqueta | "Gerar etiqueta" | Pedido que precisou de revisão nunca teve etiqueta; "de novo" confundiria | y |
| Status de pagamento parcialmente reembolsado | As regras de ação olham só o `status` do pedido, como pedido no escopo; o cancelamento olha também o `paymentStatus` | Reembolso parcial não muda o status (ASA-28); enviar um pedido parcialmente reembolsado é decisão da dona | y |
| Cancelar pedido não pago com checkout ainda aberto | Cancela; se a cliente pagar depois, o webhook marca pago (ASA-30). O diálogo de confirmação avisa | Dinheiro recebido não pode ser ignorado | y |
| Dependências da página | `@strapi/design-system` e `@strapi/icons` declarados no `backend/package.json` na versão que o `@strapi/strapi` já instala (2.0.1); `react-router-dom` importado do que o Strapi instala | Sem declarar, a página só funcionaria por içamento de pacotes; a versão é a mesma que o admin usa | y |
| Teste da página React | Só a lógica pura (rótulos, formatação, botões) tem teste unitário; os componentes passam pelo build do admin e por verificação manual | O backend não tem jsdom nem Testing Library, e E2E está fora do escopo | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Ver e buscar os pedidos ⭐ MVP

**User Story**: Como dona da loja, quero ver todos os pedidos, filtrar e buscar, para saber o que enviar e o que precisa de atenção.

**Why P1**: Sem a lista, nenhuma outra ação é alcançável.

**Acceptance Criteria**:

1. PED-01: The admin SHALL ter um item "Pedidos" no menu lateral que abre a lista de pedidos.
2. PED-02: WHEN uma admin autorizada pede a lista THEN o backend SHALL responder os pedidos do mais recente ao mais antigo por data de criação, cada um só com `id`, `orderNumber`, `createdAt`, `customerName`, `customerEmail`, `total`, `paymentMethod`, `status` e `needsReview`.
3. PED-03: WHEN a lista é pedida com `status` igual a um dos oito status do pedido THEN o backend SHALL responder só os pedidos com esse status.
4. PED-04: IF a lista é pedida com `status` fora dos oito status do pedido THEN o backend SHALL responder 400 com a mensagem "Filtro de status inválido.".
5. PED-05: WHEN a lista é pedida com `needsReview=true` THEN o backend SHALL responder só os pedidos com `needsReview` verdadeiro.
6. PED-06: WHEN a lista é pedida com `q` não vazio depois de tirar os espaços das pontas THEN o backend SHALL responder só os pedidos cujo número, nome da cliente ou e-mail contém o texto, sem diferenciar maiúsculas de minúsculas.
7. PED-07: WHEN a lista é pedida THEN o backend SHALL paginar com `page` (padrão 1) e `pageSize` (padrão 20, máximo 100) e responder `pagination` com `page`, `pageSize`, `pageCount` e `total`.
8. PED-08: IF `page` ou `pageSize` não for um inteiro positivo THEN o backend SHALL usar o valor padrão.
9. PED-09: The página SHALL mostrar cada status do pedido com o rótulo: `pending_payment` "Aguardando pagamento", `paid` "Pago", `processing` "Em preparação", `shipped` "Enviado", `delivered` "Entregue", `canceled` "Cancelado", `payment_failed` "Pagamento recusado", `refunded` "Reembolsado".
10. PED-10: The página SHALL mostrar valores como `R$ 1.234,56`, datas como `dd/mm/aaaa hh:mm` no horário de Brasília e a forma de pagamento como "Pix" ou "Cartão de crédito".
11. PED-11: WHILE um pedido tem `needsReview` verdadeiro a lista SHALL mostrar nele o selo "Precisa de revisão".

**Independent Test**: Criar pedidos com status diferentes, abrir `GET /pedidos-admin/orders?status=paid&q=maria` com token de admin e ver só os pedidos pagos da Maria, do mais novo ao mais antigo.

---

### P1: Ver o detalhe do pedido ⭐ MVP

**User Story**: Como dona da loja, quero ver tudo de um pedido numa tela, para separar, embalar e conferir valores sem abrir outro sistema.

**Why P1**: É onde ficam as ações.

**Acceptance Criteria**:

1. PED-12: WHEN uma admin autorizada pede o detalhe de um pedido THEN o backend SHALL responder número, status, status de pagamento, forma de pagamento, nome e e-mail da cliente, datas de criação, pagamento e cancelamento, itens (produto, variante, quantidade, preço unitário, total da linha), subtotal, código e desconto do cupom, desconto Pix, frete (serviço, transportadora, prazo em dias úteis, valor), total, endereço em linhas, link da etiqueta, código de rastreio, dados da revisão e as ações permitidas.
2. PED-13: The backend SHALL formatar o endereço em linhas: nome; rua, número e, se houver, " - " e o complemento; bairro, " - ", cidade, "/" e UF; "CEP " e o CEP no formato `00000-000`.
3. PED-14: IF o pedido não existe ou o id não é um inteiro positivo THEN o backend SHALL responder 404 com a mensagem "Pedido não encontrado.".
4. PED-15: The backend SHALL nunca incluir nas respostas do admin o `publicToken`, o CPF, o telefone, o id do checkout do Asaas nem o id do carrinho do Melhor Envio.
5. PED-16: WHILE o pedido tem `needsReview` verdadeiro a página de detalhe SHALL mostrar um aviso destacado com o texto das notas do pedido, ou "Motivo não informado." quando não houver nota.
6. PED-17: WHEN o pedido foi marcado como revisado THEN o detalhe SHALL trazer a data e o nome de quem revisou.
7. PED-18: The página de detalhe SHALL mostrar o botão de cada ação só quando a ação está na lista de ações permitidas que o backend devolve.

**Independent Test**: Abrir o detalhe de um pedido pago com cupom e Pix e conferir itens, descontos, frete, total e endereço em quatro linhas; conferir que o JSON não tem `publicToken`, `cpf` nem `phone`.

---

### P1: Mudar o status do pedido ⭐ MVP

**User Story**: Como dona da loja, quero marcar um pedido como enviado ou entregue e cancelar pedido não pago, para o status refletir o que aconteceu.

**Why P1**: É o dia a dia da operação.

**Acceptance Criteria**:

1. PED-19: The backend SHALL permitir cada ação só nestes casos: "Marcar como enviado" com status `paid` ou `processing`; "Marcar como entregue" com status `shipped`; "Cancelar" com status `pending_payment` ou `payment_failed` e pagamento `unpaid` ou `failed`; "Marcar como revisado" com `needsReview` verdadeiro; "Gerar etiqueta" com status `paid` ou `processing` e sem link de etiqueta.
2. PED-20: WHEN a admin marca como enviado um pedido permitido com um código de rastreio THEN o pedido SHALL ficar com status `shipped` e `shipping_tracking_code` igual ao código sem os espaços das pontas, e o backend SHALL responder 200 com o detalhe atualizado.
3. PED-21: IF o código de rastreio falta ou fica vazio depois de tirar os espaços das pontas THEN o backend SHALL responder 400 com a mensagem "Informe o código de rastreio." e não alterar o pedido.
4. PED-22: IF o código de rastreio tem mais de 64 caracteres depois de tirar os espaços das pontas THEN o backend SHALL responder 400 com a mensagem "O código de rastreio pode ter no máximo 64 caracteres." e não alterar o pedido.
5. PED-23: IF a admin tenta marcar como enviado um pedido fora de `paid` e `processing` THEN o backend SHALL responder 409 com a mensagem "Só dá para marcar como enviado um pedido pago ou em preparação." e não alterar o pedido.
6. PED-24: WHEN a admin marca como entregue um pedido `shipped` THEN o pedido SHALL ficar com status `delivered`.
7. PED-25: IF a admin tenta marcar como entregue um pedido fora de `shipped` THEN o backend SHALL responder 409 com a mensagem "Só dá para marcar como entregue um pedido enviado." e não alterar o pedido.
8. PED-26: WHEN a admin cancela um pedido permitido THEN o pedido SHALL ficar com status `canceled` e `canceledAt` preenchido, e estoque e uso de cupom SHALL continuar como estavam.
9. PED-27: IF a admin tenta cancelar um pedido com status `paid`, `processing`, `shipped` ou `delivered`, ou um pedido `pending_payment` ou `payment_failed` cujo pagamento não é `unpaid` nem `failed`, THEN o backend SHALL responder 409 com a mensagem "Pedido pago não pode ser cancelado por aqui. Para devolver o dinheiro, faça o reembolso no painel do Asaas; o pedido muda para Reembolsado sozinho." e não alterar o pedido.
10. PED-28: IF a admin tenta cancelar um pedido `canceled` THEN o backend SHALL responder 409 com a mensagem "Este pedido já está cancelado.".
11. PED-29: IF a admin tenta cancelar um pedido `refunded` THEN o backend SHALL responder 409 com a mensagem "Este pedido já foi reembolsado.".
12. PED-30: WHILE o pedido tem status `paid`, `processing`, `shipped` ou `delivered` a página de detalhe SHALL mostrar o texto "Para cancelar um pedido pago, faça o reembolso no painel do Asaas. O pedido muda para Reembolsado sozinho.".
13. PED-31: WHEN a admin clica em "Cancelar pedido" THEN a página SHALL pedir confirmação num diálogo antes de enviar, avisando que, se a cliente pagar depois, o pedido volta a ficar pago.
14. PED-32: WHEN a admin marca como revisado um pedido com `needsReview` verdadeiro THEN o pedido SHALL ficar com `needsReview` falso, `reviewedAt` com a data da ação e `reviewedBy` com nome e sobrenome da admin, ou o e-mail quando ela não tem nome.
15. PED-33: IF a admin tenta marcar como revisado um pedido com `needsReview` falso THEN o backend SHALL responder 409 com a mensagem "Este pedido não está marcado para revisão.".

**Independent Test**: Num pedido pago, marcar como enviado com " BR123 " e ver `shipped` com "BR123"; tentar cancelar e receber 409 com a mensagem do Asaas.

---

### P1: Ações seguras com duas abas abertas ⭐ MVP

**User Story**: Como dona da loja, quero que clicar duas vezes ou em duas abas nunca deixe o pedido errado, para confiar no que a tela mostra.

**Why P1**: Pedido em estado inválido gera envio sem pagamento ou cliente sem resposta.

**Acceptance Criteria**:

1. PED-34: The backend SHALL gravar cada mudança de status com um `UPDATE` condicional que só altera o pedido se o status (e, no cancelamento, o status de pagamento; na revisão, o `needsReview`) ainda é o que a regra permite.
2. PED-35: IF o pedido mudou entre a leitura e a gravação e o `UPDATE` condicional não altera nada THEN o backend SHALL responder 409 com a mensagem "O pedido foi alterado enquanto você olhava. Recarregue a página e confira.".
3. PED-36: WHEN duas requisições da mesma ação chegam ao mesmo tempo para o mesmo pedido THEN exatamente uma SHALL receber 200 e a outra 409, e o pedido SHALL terminar no status de destino da ação. A perdedora SHALL receber a mensagem de PED-35 quando leu o pedido antes da gravação da outra, ou a recusa da ação para o novo estado quando leu depois: "Só dá para marcar como enviado um pedido pago ou em preparação." (enviar), "Só dá para marcar como entregue um pedido enviado." (entregar), "Este pedido já está cancelado." (cancelar) ou "Este pedido não está marcado para revisão." (revisar).

**Independent Test**: Disparar ao mesmo tempo dois "marcar como entregue" para um pedido enviado e ver um 200, um 409 e o pedido entregue.

---

### P1: Gerar a etiqueta sem comprar duas vezes ⭐ MVP

**User Story**: Como dona da loja, quero gerar a etiqueta de novo quando ela falhou, para não depender de quem programa e sem pagar duas etiquetas.

**Why P1**: Hoje uma falha do Melhor Envio deixa o pedido sem etiqueta e só aparece no log.

**Acceptance Criteria**:

1. PED-37: WHEN a admin gera a etiqueta de um pedido permitido sem carrinho no Melhor Envio THEN o backend SHALL criar o carrinho, comprar, gerar e imprimir a etiqueta, gravar o id do carrinho e o link da etiqueta, e responder 200 com o detalhe contendo o link.
2. PED-38: WHEN o pedido já tem carrinho e o Melhor Envio informa que ele não foi pago THEN o backend SHALL comprar, gerar e imprimir sem criar outro carrinho.
3. PED-39: WHEN o pedido já tem carrinho e o Melhor Envio informa que ele foi pago e não gerado THEN o backend SHALL gerar e imprimir sem chamar a compra.
4. PED-40: WHEN o pedido já tem carrinho e o Melhor Envio informa que a etiqueta foi gerada THEN o backend SHALL só imprimir.
5. PED-41: IF o Melhor Envio responde 404 ao consultar o carrinho gravado THEN o backend SHALL criar um carrinho novo e seguir como em PED-37.
6. PED-42: IF o Melhor Envio informa que o carrinho foi cancelado ou expirou THEN o backend SHALL responder 409 com a mensagem "A etiqueta deste pedido foi cancelada no Melhor Envio. Gere uma nova pelo painel do Melhor Envio." sem chamar a compra.
7. PED-43: IF a admin tenta gerar a etiqueta de um pedido que já tem link de etiqueta THEN o backend SHALL responder 409 com a mensagem "Este pedido já tem etiqueta." sem chamar o Melhor Envio.
8. PED-44: IF a admin tenta gerar a etiqueta de um pedido fora de `paid` e `processing` THEN o backend SHALL responder 409 com a mensagem "Só dá para gerar etiqueta de pedido pago ou em preparação." sem chamar o Melhor Envio.
9. PED-45: WHILE outra geração de etiqueta do mesmo pedido começou há menos de 5 minutos o backend SHALL responder 409 com a mensagem "A etiqueta já está sendo gerada. Aguarde um minuto e recarregue a página." sem chamar o Melhor Envio.
10. PED-46: WHEN a trava da etiqueta tem 5 minutos ou mais THEN o backend SHALL assumir a trava e gerar a etiqueta.
11. PED-47: WHEN a geração termina, com sucesso ou com erro THEN o backend SHALL liberar a trava.
12. PED-48: IF a criação do carrinho falha no Melhor Envio THEN o backend SHALL responder 502 com a mensagem "Não foi possível criar o envio no Melhor Envio. Tente de novo em alguns minutos.".
13. PED-49: IF a consulta do carrinho falha no Melhor Envio com erro diferente de 404 THEN o backend SHALL responder 502 com a mensagem "Não foi possível conferir a etiqueta no Melhor Envio. Tente de novo em alguns minutos." sem chamar a compra.
14. PED-50: IF a compra falha no Melhor Envio THEN o backend SHALL responder 502 com a mensagem "O Melhor Envio não concluiu a compra da etiqueta. Confira o saldo da carteira no Melhor Envio e tente de novo." e manter o id do carrinho gravado.
15. PED-51: IF a geração ou a impressão falha no Melhor Envio THEN o backend SHALL responder 502 com a mensagem "A etiqueta já foi comprada, mas o Melhor Envio não liberou o arquivo. Tente de novo em alguns minutos; ela não será comprada outra vez." e manter o id do carrinho gravado.
16. PED-52: IF o pedido não tem serviço de frete, destinatário, itens, ou algum produto não tem peso e medidas THEN o backend SHALL responder 422 com a mensagem "Faltam dados do frete, do endereço ou dos produtos (peso e medidas) para gerar a etiqueta." sem comprar.
17. PED-53: WHEN um pagamento é confirmado sem revisão THEN a etiqueta automática SHALL usar o mesmo fluxo e a mesma trava de PED-37 a PED-47.
18. PED-54: WHEN a geração termina THEN a página SHALL mostrar "Etiqueta gerada." com o link, ou a mensagem de erro do backend.

**Independent Test**: Com o Melhor Envio simulado falhando na geração, gerar a etiqueta (502 com a mensagem de etiqueta já comprada), voltar o simulador ao normal, gerar de novo e ver o link gravado com uma única chamada de compra.

---

### P1: Acesso só para admin ⭐ MVP

**User Story**: Como dona da loja, quero que só quem eu autorizei no admin veja os dados das clientes, para cumprir a LGPD.

**Why P1**: A página mostra nome, e-mail e endereço.

**Acceptance Criteria**:

1. PED-55: IF uma requisição a qualquer rota `/pedidos-admin` chega sem token de admin válido THEN o backend SHALL responder 401 e não alterar nenhum pedido.
2. PED-56: IF a admin não tem permissão de leitura de Pedido no Content Manager THEN o backend SHALL responder 403 à lista e ao detalhe.
3. PED-57: IF a admin não tem permissão de edição de Pedido no Content Manager THEN o backend SHALL responder 403 às ações e não alterar o pedido.
4. PED-58: The item "Pedidos" do menu SHALL aparecer só para admin com permissão de leitura de Pedido.
5. PED-59: The backend SHALL registrar no log cada ação com o id do pedido, a ação e o id da admin, sem nome, e-mail, CPF, telefone ou endereço da cliente.
6. PED-60: IF a geração da etiqueta falha THEN o backend SHALL registrar no log o id do pedido, a etapa e o status HTTP do Melhor Envio, sem nome, e-mail, CPF, telefone ou endereço da cliente.

**Independent Test**: Chamar `GET /pedidos-admin/orders` sem token (401) e com token de uma admin sem permissão de Pedido (403).

---

### P2: Página acessível e clara

**User Story**: Como dona da loja, quero uma página com textos simples e que funcione com teclado e leitor de tela, para usar sem ajuda.

**Why P2**: Melhora o uso diário; as regras já estão garantidas no servidor.

**Acceptance Criteria**:

1. PED-61: The página SHALL usar os componentes do `@strapi/design-system`, com rótulo visível em cada campo de filtro, busca e código de rastreio.
2. PED-62: IF o backend recusa o código de rastreio THEN a página SHALL mostrar a mensagem ligada ao campo do código (`Field.Error`).
3. PED-63: WHEN uma ação termina THEN a página SHALL mostrar uma notificação em português com o resultado e mostrar o detalhe atualizado: no sucesso, o detalhe que a própria ação devolve (sem nova leitura); no erro, o detalhe lido de novo do backend. Exceção: o 400 de código de rastreio inválido (PED-22) aparece no próprio campo do diálogo de envio, sem notificação e sem nova leitura.
4. PED-64: WHEN a resposta de erro do backend não traz mensagem THEN a página SHALL mostrar "Algo deu errado. Tente de novo.".

**Independent Test**: Navegar pela página só com teclado, abrir o diálogo de envio, enviar vazio e ouvir a mensagem ligada ao campo.

---

## Edge Cases

- PED-65: WHEN a lista é pedida com `q` de mais de 100 caracteres THEN o backend SHALL buscar só pelos 100 primeiros.
- PED-66: WHEN nenhum pedido corresponde aos filtros THEN o backend SHALL responder lista vazia com `total` 0 e `pageCount` 1, e a página SHALL mostrar "Nenhum pedido encontrado.".
- PED-67: IF o pedido não tem `customerName` THEN a lista SHALL mostrar o nome do destinatário do endereço, e na falta dele, "—".

---

## Implicit-Requirement Dimensions (sweep)

| Dimensão | Coberta por |
| -------- | ----------- |
| Validação de entrada e limites | PED-04, PED-06, PED-07, PED-08, PED-14, PED-21, PED-22, PED-65 |
| Falhas e falhas parciais | PED-47 a PED-52 |
| Idempotência, reenvio, duplicados | PED-36, PED-38 a PED-43, PED-45 |
| Autenticação e limites de uso | PED-55 a PED-58; limite de taxa N/A porque as rotas exigem admin autenticada e o volume é de uma pessoa |
| Concorrência e ordem | PED-34, PED-35, PED-36, PED-45, PED-46, PED-53 |
| Ciclo de vida e expiração | PED-46 (trava expira em 5 min); retenção de dados N/A porque a feature não cria nem apaga pedidos |
| Observabilidade | PED-59, PED-60 |
| Falha de dependência externa | PED-48 a PED-51 |
| Integridade das transições | PED-19, PED-20, PED-23 a PED-29, PED-32, PED-33 |

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| PED-01 | P1: Ver e buscar | Execute | Verified |
| PED-02 | P1: Ver e buscar | Execute | Verified |
| PED-03 | P1: Ver e buscar | Execute | Verified |
| PED-04 | P1: Ver e buscar | Execute | Verified |
| PED-05 | P1: Ver e buscar | Execute | Verified |
| PED-06 | P1: Ver e buscar | Execute | Verified |
| PED-07 | P1: Ver e buscar | Execute | Verified |
| PED-08 | P1: Ver e buscar | Execute | Verified |
| PED-09 | P1: Ver e buscar | Execute | Verified |
| PED-10 | P1: Ver e buscar | Execute | Verified |
| PED-11 | P1: Ver e buscar | Execute | Verified |
| PED-12 | P1: Detalhe | Execute | Verified |
| PED-13 | P1: Detalhe | Execute | Verified |
| PED-14 | P1: Detalhe | Execute | Verified |
| PED-15 | P1: Detalhe | Execute | Verified |
| PED-16 | P1: Detalhe | Execute | Verified |
| PED-17 | P1: Detalhe | Execute | Verified |
| PED-18 | P1: Detalhe | Execute | Verified |
| PED-19 | P1: Mudar o status | Execute | Verified |
| PED-20 | P1: Mudar o status | Execute | Verified |
| PED-21 | P1: Mudar o status | Execute | Verified |
| PED-22 | P1: Mudar o status | Execute | Verified |
| PED-23 | P1: Mudar o status | Execute | Verified |
| PED-24 | P1: Mudar o status | Execute | Verified |
| PED-25 | P1: Mudar o status | Execute | Verified |
| PED-26 | P1: Mudar o status | Execute | Verified |
| PED-27 | P1: Mudar o status | Execute | Verified |
| PED-28 | P1: Mudar o status | Execute | Verified |
| PED-29 | P1: Mudar o status | Execute | Verified |
| PED-30 | P1: Mudar o status | Execute | Verified |
| PED-31 | P1: Mudar o status | Execute | Verified |
| PED-32 | P1: Mudar o status | Execute | Verified |
| PED-33 | P1: Mudar o status | Execute | Verified |
| PED-34 | P1: Duas abas | Execute | Verified |
| PED-35 | P1: Duas abas | Execute | Verified |
| PED-36 | P1: Duas abas | Execute | Verified |
| PED-37 | P1: Etiqueta | Execute | Verified |
| PED-38 | P1: Etiqueta | Execute | Verified |
| PED-39 | P1: Etiqueta | Execute | Verified |
| PED-40 | P1: Etiqueta | Execute | Verified |
| PED-41 | P1: Etiqueta | Execute | Verified |
| PED-42 | P1: Etiqueta | Execute | Verified |
| PED-43 | P1: Etiqueta | Execute | Verified |
| PED-44 | P1: Etiqueta | Execute | Verified |
| PED-45 | P1: Etiqueta | Execute | Verified |
| PED-46 | P1: Etiqueta | Execute | Verified |
| PED-47 | P1: Etiqueta | Execute | Verified |
| PED-48 | P1: Etiqueta | Execute | Verified |
| PED-49 | P1: Etiqueta | Execute | Verified |
| PED-50 | P1: Etiqueta | Execute | Verified |
| PED-51 | P1: Etiqueta | Execute | Verified |
| PED-52 | P1: Etiqueta | Execute | Verified |
| PED-53 | P1: Etiqueta | Execute | Verified |
| PED-54 | P1: Etiqueta | Execute | Verified |
| PED-55 | P1: Acesso | Execute | Verified |
| PED-56 | P1: Acesso | Execute | Verified |
| PED-57 | P1: Acesso | Execute | Verified |
| PED-58 | P1: Acesso | Execute | Verified |
| PED-59 | P1: Acesso | Execute | Verified |
| PED-60 | P1: Acesso | Execute | Verified |
| PED-61 | P2: Página acessível | Execute | Verified |
| PED-62 | P2: Página acessível | Execute | Verified |
| PED-63 | P2: Página acessível | Execute | Verified |
| PED-64 | P2: Página acessível | Execute | Verified |
| PED-65 | Edge cases | Execute | Verified |
| PED-66 | Edge cases | Execute | Verified |
| PED-67 | Edge cases | Execute | Verified |

**Coverage:** 67 total, 67 mapped to tasks (T1–T19), 0 unmapped

---

## Success Criteria

- [ ] A dona acha um pedido pela busca e o marca como enviado em menos de 1 minuto
- [ ] Nenhuma combinação de cliques, inclusive em duas abas, leva a um status fora da tabela de PED-19 (testes de integração)
- [ ] Gerar a etiqueta várias vezes depois de falhas faz no máximo uma chamada de compra ao Melhor Envio por pedido (testes de integração)
- [ ] Nenhuma resposta do admin contém `publicToken`, CPF ou telefone (testes de integração)
