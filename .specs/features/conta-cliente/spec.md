# Conta da cliente — Especificação

## Problem Statement

A loja não tem login. A cliente compra como convidada e, depois do pagamento, só acompanha o pedido pelo link da página de sucesso ou pelo e-mail de confirmação. O backend já tem `GET /api/clientes/me`, `PUT /api/clientes/me` e `GET /api/me/pedidos`, mas nada no site os usa. A chamada que o checkout faz a `PUT /clientes/me` sai sem token e falha em silêncio. Além disso, `GET /api/me/pedidos/:id` devolve a linha crua do pedido, com `publicToken`, `paymentCheckoutId` e campos internos.

## Goals

- [ ] A cliente cria a conta, confirma o e-mail, entra, sai e recupera a senha sozinha, pelo site
- [ ] Em "Minha conta" ela vê todos os pedidos dela, inclusive os feitos sem conta com o mesmo e-mail, e o detalhe de cada um
- [ ] Comprar logada preenche os dados sozinho e vincula o pedido à conta; comprar sem conta continua funcionando como hoje
- [ ] Ela edita os próprios dados e endereço, troca a senha e exclui a conta
- [ ] Nenhuma resposta da API de conta expõe token público, dados de pagamento ou campos internos do pedido

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Login com Google, Apple ou outras redes | Não pedido |
| Trocar o e-mail da conta | Não pedido; exige nova confirmação e mexe no vínculo dos pedidos por e-mail |
| Criar a conta a partir da página de sucesso do pedido | Não pedido |
| Pagar de novo, pela conta, um pedido que ficou aguardando pagamento | Não pedido; o pedido pendente expira e a cliente faz outro |
| Vários endereços salvos | Não pedido; a conta guarda um endereço de entrega |
| Lista de desejos, avaliações, cupons da cliente | Não pedidos |
| Revogar sessões já abertas em outros aparelhos ao sair ou trocar a senha | O Strapi usa token sem estado; ver Assumptions |
| Proxy reverso para o limite de tentativas enxergar o IP real | Item de infraestrutura do checklist |
| Banner de cookies | Item [depois] do checklist; o site usa só o cookie de sessão, necessário ao serviço |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Conta para comprar | Opcional: compra sem conta continua igual a hoje | Decisão da dona do projeto; exigir cadastro faz gente desistir | y |
| Pedidos feitos sem conta | Aparecem em "Minha conta" quando o `customerEmail` do pedido é igual ao e-mail da conta (sem diferenciar maiúsculas), além dos pedidos vinculados à conta | Decisão da dona do projeto | y |
| Confirmação de e-mail | Obrigatória: a conta só entra depois de clicar no link enviado por e-mail | Decisão da dona do projeto; sem confirmar, qualquer pessoa veria os pedidos de outra só cadastrando o e-mail dela | y |
| Conteúdo de "Minha conta" | Pedidos (lista e detalhe), dados e endereço, trocar senha e excluir conta | Decisão da dona do projeto | y |
| Pedidos depois de excluir a conta | Ficam guardados com os dados do pedido, sem vínculo com a conta; só o admin vê | Obrigação de guardar registros da venda; a LGPD permite manter dados para cumprir obrigação legal | y |
| Excluir a conta e cadastrar de novo com o mesmo e-mail | A conta nova vê os pedidos antigos daquele e-mail depois de confirmar o e-mail | É a mesma regra de vínculo por e-mail confirmado; quem confirma o e-mail é dona dele | y |
| Onde fica a sessão | Cookie `httpOnly`, `SameSite=Lax`, `Secure` em produção, criado pelo servidor do Next; o token nunca vai para o JavaScript da página nem para o `localStorage` | Um script injetado na página não consegue ler o token | y |
| Duração da sessão | 30 dias, o padrão do Strapi; sem "manter conectada" | Valor já em uso pelo Strapi; loja pequena, sem dado de pagamento salvo | y |
| Sair e trocar a senha | Sair apaga o cookie deste navegador; trocar a senha mantém esta sessão. Tokens já emitidos para outros aparelhos continuam válidos até expirar | O Strapi não guarda sessões no modo atual; revogar exige outra estratégia (fora do escopo) | y |
| E-mails de conta | Confirmação de cadastro e nova senha saem pelo Resend, com o mesmo `EMAIL_FROM` dos e-mails do pedido, em português, HTML e texto | Decisão do negócio (Resend); hoje o Strapi mandaria pelo `sendmail`, que não funciona em produção | y |
| Resend sem configuração | O cadastro funciona, o e-mail não sai e o Strapi avisa na inicialização "[email] e-mails de conta desligados: falta {VAR}"; em desenvolvimento a conta é confirmada pelo admin | Mesmo comportamento dos e-mails do pedido; registrar o link no log vazaria o token | y |
| Links dos e-mails | Apontam para o site: `{STORE_PUBLIC_URL}/confirmar-email?confirmation={token}` e `{STORE_PUBLIC_URL}/redefinir-senha?code={código}` | A cliente fica no site da loja, com mensagens em português, em vez de cair numa resposta JSON do Strapi | y |
| Redefinir a senha de conta não confirmada | Troca a senha, mas não confirma o e-mail | Comportamento do Strapi; o login continua pedindo a confirmação e oferece reenviar o link | y |
| Cadastro com e-mail que já tem conta | Mensagem "Já existe uma conta com este e-mail." com links para entrar e recuperar a senha | Esconder a existência da conta confunde quem esqueceu que tinha cadastro; o limite de tentativas freia a varredura | y |
| Limite de tentativas | 5 tentativas a cada 5 minutos por rota, contadas pelo e-mail enviado (cadastro, login, reenvio, esqueci a senha), pelo token do link (confirmar, nova senha) ou pela conta logada (excluir), nunca num contador único da loja | Todas as chamadas chegam ao Strapi pelo servidor do Next, então o IP sozinho juntaria todas as clientes num só limite; o IP real fica para quando houver proxy (item de infraestrutura) | y |
| Validade dos links | Link de nova senha vale 1 hora; link de confirmação vale 7 dias; link vencido mostra a mesma mensagem de link inválido | O Strapi não expira esses links; um link de senha esquecido na caixa de entrada não pode valer para sempre | y |
| Tokens dos links no banco | O banco guarda só o hash (SHA-256) do token; o token aparece apenas no e-mail | Um vazamento do banco não entrega links válidos | y |
| Permissões e configurações do Strapi | Definidas pelo código na inicialização (papel Authenticated, cadastro próprio do Strapi desligado, confirmação ligada, rotas `/api/auth/*` fechadas ao público), sem passo manual no admin | Hoje o papel Authenticated não tem nenhuma permissão no banco; servidor novo precisa funcionar sem clique no painel | y |
| Pedidos na lista | 10 por página, do mais recente ao mais antigo, com "Anterior" e "Próxima" | Volume pequeno; mesma paginação já usada no site | y |
| Rótulos de status | Os mesmos do admin: Aguardando pagamento, Pago, Em preparação, Enviado, Entregue, Cancelado, Pagamento recusado, Reembolsado | A cliente e a loja falam do pedido com as mesmas palavras | y |
| Endereço do pedido na URL | `/minha-conta/pedidos/{orderNumber}` | Número que a cliente reconhece no e-mail; a posse é conferida no backend | y |
| Compra logada | E-mail do pedido é o da conta, sem edição; os dados usados no pedido viram os dados salvos da conta | Mantém o comportamento que o checkout já pretendia (`hasCustomerSession`) | y |
| Sessão expirada no meio do checkout | O pedido é criado como convidada, sem erro; como o e-mail é o da conta, ele aparece em "Minha conta" pela regra do e-mail | A cliente não perde a compra por causa da sessão | y |
| Consentimento | Texto no cadastro: "Ao criar sua conta, você concorda com os Termos e Condições e a Política de Privacidade.", com links | Informa a base legal sem caixa de seleção; a revisão da política é outro item do checklist | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Criar a conta e confirmar o e-mail ⭐ MVP

**User Story**: Como cliente, quero criar uma conta com meu e-mail, para acompanhar meus pedidos e não digitar meus dados a cada compra.

**Why P1**: Sem conta não existe nenhuma das outras histórias.

**Acceptance Criteria**:

1. CONTA-01: WHEN a visitante envia o formulário de `/cadastro` com nome, e-mail e senha válidos THEN o sistema SHALL criar a conta ainda não confirmada, com o nome salvo nos dados da cliente, e mostrar "Enviamos um link de confirmação para {e-mail}. Abra o e-mail para ativar sua conta."
2. CONTA-02: WHEN uma conta é criada THEN o backend SHALL enviar ao e-mail cadastrado um e-mail com o assunto "Confirme seu e-mail — Embare Pearls" e um link para `{STORE_PUBLIC_URL}/confirmar-email?confirmation={token}`.
3. CONTA-03: IF o e-mail informado já pertence a uma conta THEN o sistema SHALL mostrar "Já existe uma conta com este e-mail." com links para `/entrar` e `/esqueci-senha`, sem criar outra conta.
4. CONTA-04: IF a senha tem menos de 8 caracteres THEN o sistema SHALL recusar o cadastro com "A senha precisa ter pelo menos 8 caracteres."
5. CONTA-05: IF a senha tem mais de 72 caracteres THEN o sistema SHALL recusar o cadastro com "A senha pode ter no máximo 72 caracteres."
6. CONTA-06: IF o e-mail não tem formato válido THEN o sistema SHALL recusar o cadastro com "Informe um e-mail válido."
7. CONTA-07: IF o nome está vazio ou só com espaços THEN o sistema SHALL recusar o cadastro com "Informe seu nome."
8. CONTA-08: WHEN a cliente abre `/confirmar-email` com um token válido THEN o sistema SHALL confirmar a conta e levá-la a `/entrar` com a mensagem "E-mail confirmado. Agora é só entrar."
9. CONTA-09: IF o token de confirmação é inválido, já foi usado ou tem mais de 7 dias THEN o sistema SHALL mostrar "Link de confirmação inválido ou já usado." com o botão "Reenviar link de confirmação".
10. CONTA-10: The backend SHALL ignorar no cadastro qualquer campo além de nome, e-mail e senha (como `role`, `confirmed` ou `blocked`).
11. CONTA-11: The página `/cadastro` SHALL mostrar "Ao criar sua conta, você concorda com os Termos e Condições e a Política de Privacidade." com links para `/termos-e-condicoes` e `/politica-de-privacidade`.

**Independent Test**: Cadastrar uma conta com o Resend falso, abrir o link do e-mail capturado e ver a mensagem de e-mail confirmado.

---

### P1: Entrar e sair ⭐ MVP

**User Story**: Como cliente, quero entrar com e-mail e senha e sair quando quiser, para acessar minha conta com segurança.

**Why P1**: Porta de entrada de "Minha conta" e da compra logada.

**Acceptance Criteria**:

1. CONTA-12: WHEN a cliente envia em `/entrar` o e-mail e a senha corretos de uma conta confirmada THEN o sistema SHALL abrir a sessão e levá-la ao caminho do parâmetro `voltar` ou, sem ele, a `/minha-conta`.
2. CONTA-13: IF o e-mail não tem conta ou a senha está errada THEN o sistema SHALL mostrar "E-mail ou senha incorretos." sem dizer qual dos dois.
3. CONTA-14: IF a conta ainda não foi confirmada THEN o sistema SHALL mostrar "Confirme seu e-mail para entrar." com o botão "Reenviar link de confirmação".
4. CONTA-15: WHEN a cliente pede para reenviar o link de confirmação THEN o sistema SHALL mostrar "Se houver uma conta pendente com este e-mail, enviamos um novo link." e, quando houver conta não confirmada, enviar o e-mail de CONTA-02.
5. CONTA-16: IF o backend recusa a tentativa por excesso de tentativas THEN o sistema SHALL mostrar "Muitas tentativas. Tente de novo em alguns minutos."
6. CONTA-17: IF o parâmetro `voltar` não é um caminho do próprio site (não começa com uma única `/`) THEN o sistema SHALL ignorá-lo e levar a cliente a `/minha-conta`.
7. CONTA-18: The token da sessão SHALL ficar só num cookie `httpOnly` com `SameSite=Lax`, `Secure` em produção e validade de 30 dias, nunca no `localStorage` nem em resposta lida pelo JavaScript da página.
8. CONTA-19: WHEN a cliente clica em "Sair" THEN o sistema SHALL apagar o cookie da sessão e levá-la à página inicial.
9. CONTA-20: WHILE há sessão aberta o ícone de pessoa do cabeçalho SHALL ser um link para `/minha-conta` com o nome acessível "Minha conta"; WHILE não há sessão SHALL ser um link para `/entrar` com o nome acessível "Entrar".

**Independent Test**: Entrar com uma conta confirmada, ver "Minha conta", sair e conferir que `/minha-conta` volta a pedir login.

---

### P1: Recuperar a senha ⭐ MVP

**User Story**: Como cliente que esqueceu a senha, quero receber um link para criar outra, para não perder o acesso à conta.

**Why P1**: Sem isso, quem esquece a senha perde a conta.

**Acceptance Criteria**:

1. CONTA-21: WHEN a cliente envia um e-mail em `/esqueci-senha` THEN o sistema SHALL mostrar "Se houver uma conta com este e-mail, enviamos um link para criar uma nova senha.", exista a conta ou não.
2. CONTA-22: WHEN o e-mail enviado em `/esqueci-senha` pertence a uma conta THEN o backend SHALL enviar um e-mail com o assunto "Criar nova senha — Embare Pearls" e um link para `{STORE_PUBLIC_URL}/redefinir-senha?code={código}`.
3. CONTA-23: WHEN a cliente envia em `/redefinir-senha` um código válido e a mesma senha nova duas vezes, entre 8 e 72 caracteres THEN o sistema SHALL trocar a senha e levá-la a `/entrar` com a mensagem "Senha alterada. Entre com a nova senha."
4. CONTA-24: IF o código é inválido, já foi usado ou tem mais de 1 hora THEN o sistema SHALL mostrar "Link inválido ou já usado. Peça um novo." com um link para `/esqueci-senha`.
5. CONTA-25: IF as duas senhas digitadas são diferentes THEN o sistema SHALL recusar com "As senhas não são iguais."

**Independent Test**: Pedir nova senha com o Resend falso, abrir o link capturado, trocar a senha e entrar com a senha nova.

---

### P1: Ver meus pedidos ⭐ MVP

**User Story**: Como cliente, quero ver a lista dos meus pedidos e o detalhe de cada um, para acompanhar pagamento e entrega.

**Why P1**: É o motivo da conta, segundo a decisão do negócio.

**Acceptance Criteria**:

1. CONTA-26: WHILE não há sessão válida o sistema SHALL levar quem abre qualquer página de `/minha-conta` a `/entrar?voltar={caminho aberto}`.
2. CONTA-27: WHEN a cliente abre `/minha-conta` THEN o sistema SHALL listar os pedidos vinculados à conta e os pedidos sem conta cujo e-mail é igual ao da conta (sem diferenciar maiúsculas), 10 por página, do mais recente ao mais antigo.
3. CONTA-28: The lista SHALL mostrar, para cada pedido, o número, a data (dd/mm/aaaa), o status com os rótulos do admin e o total em R$, com link para `/minha-conta/pedidos/{orderNumber}`.
4. CONTA-29: WHEN a cliente não tem nenhum pedido THEN o sistema SHALL mostrar "Você ainda não tem pedidos." com o link "Ver produtos" para a página inicial.
5. CONTA-30: WHEN a cliente abre o detalhe de um pedido dela THEN o sistema SHALL mostrar número, data, status, forma de pagamento, itens (nome, variante quando houver, quantidade e total da linha), subtotal, desconto do cupom quando houver, desconto Pix quando houver, frete, total, endereço de entrega em linhas, serviço de entrega com o prazo em dias úteis e, quando houver, o código de rastreio.
6. CONTA-31: IF o pedido aberto não existe ou não é da cliente THEN o sistema SHALL mostrar "Pedido não encontrado." com status HTTP 404, sem diferenciar os dois casos.
7. CONTA-32: The respostas de `GET /api/me/pedidos` e `GET /api/me/pedidos/:id` SHALL conter só os campos necessários a CONTA-28 e CONTA-30, nunca `publicToken`, `paymentCheckoutId`, `metadata`, notas internas, `needsReview`, `stockApplied`, `reviewedBy`, dados da etiqueta, CPF nem telefone.
8. CONTA-33: IF `GET /api/me/pedidos` ou `GET /api/me/pedidos/:id` é chamado sem token válido THEN o backend SHALL responder 401 ou 403 sem dados de pedido.

**Independent Test**: Com uma conta que tem um pedido vinculado e um pedido de convidada com o mesmo e-mail, entrar e ver os dois na lista e no detalhe, sem os campos proibidos na resposta.

---

### P1: Comprar logada ⭐ MVP

**User Story**: Como cliente com conta, quero que o carrinho já venha com meus dados e que o pedido fique na minha conta, para comprar mais rápido.

**Why P1**: É o que liga a conta à compra; hoje a chamada que salva os dados falha em silêncio.

**Acceptance Criteria**:

1. CONTA-34: WHILE há sessão aberta o formulário de dados do carrinho SHALL vir preenchido com nome, telefone, CPF e endereço salvos na conta, e o e-mail da conta SHALL aparecer sem edição.
2. CONTA-35: WHEN a cliente logada finaliza o pedido THEN o backend SHALL vincular o pedido à conta dela.
3. CONTA-36: WHEN a cliente logada finaliza o pedido THEN o sistema SHALL salvar na conta o nome, o telefone, o CPF e o endereço usados no pedido.
4. CONTA-37: WHILE não há sessão o carrinho SHALL funcionar como hoje e mostrar "Já tem conta? Entrar", com link para `/entrar?voltar=/carrinho`.
5. CONTA-38: IF a sessão expirou quando a cliente finaliza o pedido THEN o backend SHALL criar o pedido como convidada, sem erro.

**Independent Test**: Entrar, abrir o carrinho com os dados preenchidos, finalizar no sandbox e ver o pedido em "Minha conta".

---

### P2: Editar meus dados e endereço

**User Story**: Como cliente, quero corrigir meus dados e meu endereço na conta, para as próximas compras saírem certas.

**Why P2**: A compra logada já salva os dados; editar fora do carrinho é conveniência.

**Acceptance Criteria**:

1. CONTA-39: WHEN a cliente salva em `/minha-conta/dados` nome, telefone, CPF e endereço válidos THEN o sistema SHALL gravá-los na conta e mostrar "Dados salvos."
2. CONTA-40: IF algum campo não passa nas mesmas regras do formulário do carrinho THEN o sistema SHALL recusar o envio e mostrar a mensagem do campo, como no carrinho.
3. CONTA-41: IF o CPF informado já está em outra conta THEN o sistema SHALL recusar com "Este CPF já está em outra conta."
4. CONTA-42: IF `PUT /api/clientes/me` recebe um endereço com campo faltando, CEP sem 8 dígitos ou UF que não existe THEN o backend SHALL responder 400 sem gravar nada.
5. CONTA-43: The página `/minha-conta/dados` SHALL mostrar o e-mail da conta sem permitir edição.

**Independent Test**: Entrar, mudar o telefone e o endereço, recarregar a página e ver os dados novos.

---

### P2: Trocar a senha

**User Story**: Como cliente, quero trocar minha senha informando a atual, para manter a conta segura sem depender do e-mail.

**Why P2**: A recuperação por e-mail já cobre quem esqueceu a senha.

**Acceptance Criteria**:

1. CONTA-44: WHEN a cliente envia em `/minha-conta/senha` a senha atual correta e a mesma senha nova duas vezes, entre 8 e 72 caracteres THEN o sistema SHALL trocar a senha, manter a sessão aberta e mostrar "Senha alterada."
2. CONTA-45: IF a senha atual está errada THEN o sistema SHALL recusar com "Senha atual incorreta."
3. CONTA-46: IF a senha nova é igual à atual THEN o sistema SHALL recusar com "A nova senha precisa ser diferente da atual."

**Independent Test**: Trocar a senha, sair e entrar com a nova.

---

### P2: Excluir a conta

**User Story**: Como cliente, quero excluir minha conta e meus dados pessoais, para exercer meu direito pela LGPD.

**Why P2**: Também pode ser atendido pelo contato da loja, mas a dona do projeto pediu o botão.

**Acceptance Criteria**:

1. CONTA-47: WHEN a cliente confirma em `/minha-conta/excluir` com a senha correta THEN o sistema SHALL apagar a conta e os dados salvos dela (nome, telefone, CPF, data de nascimento, endereços), encerrar a sessão e levá-la a `/entrar` com a mensagem "Sua conta foi excluída."
2. CONTA-48: WHEN uma conta é excluída THEN o backend SHALL manter os pedidos dela com os dados do pedido, sem vínculo com a conta.
3. CONTA-49: IF a senha informada está errada THEN o sistema SHALL recusar com "Senha incorreta." sem apagar nada.
4. CONTA-50: The página `/minha-conta/excluir` SHALL explicar, antes do botão, que a exclusão não pode ser desfeita e que os pedidos ficam guardados pela loja por obrigação legal.

**Independent Test**: Excluir uma conta com um pedido, ver que não dá mais para entrar e que o pedido continua no admin.

---

## Edge Cases

- CONTA-51: IF o Resend falha ao enviar o e-mail de confirmação ou de nova senha THEN o sistema SHALL mostrar a mesma mensagem de sucesso de CONTA-01, CONTA-15 ou CONTA-21 e registrar no log "[email] conta {id}: falha ao enviar {confirmação|nova senha} ({motivo})".
- CONTA-52: WHERE falta `RESEND_API_KEY` ou `EMAIL_FROM` the backend SHALL criar contas normalmente, não enviar os e-mails de conta e registrar na inicialização "[email] e-mails de conta desligados: falta {VAR}".
- CONTA-53: WHEN o Strapi inicia THEN o backend SHALL deixar o papel Authenticated com acesso a `GET /clientes/me`, `PUT /clientes/me`, `GET /me/pedidos` e `GET /me/pedidos/:id`, o cadastro próprio do Strapi desligado, a confirmação de e-mail ligada e as rotas `/api/auth/*` do Strapi fechadas ao público, sem passo manual no admin.
- CONTA-54: The logs de conta SHALL conter só o id da conta e o resultado, nunca e-mail, senha, token, CPF nem telefone.
- CONTA-55: WHEN um formulário de conta é enviado com erro THEN o sistema SHALL ligar cada mensagem ao seu campo (`aria-invalid` e `aria-describedby`) e mover o foco para o primeiro campo com erro.
- CONTA-56: The e-mails de conta SHALL ser em português, com "Embare Pearls" no assunto e no rodapé, remetente `EMAIL_FROM`, e versões HTML e texto.
- CONTA-57: WHEN uma conta é excluída THEN o backend SHALL registrar no log "[conta] conta {id} excluída".

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| CONTA-01 | P1: Criar a conta | Execute | Verified |
| CONTA-02 | P1: Criar a conta | Execute | Verified |
| CONTA-03 | P1: Criar a conta | Execute | Verified |
| CONTA-04 | P1: Criar a conta | Execute | Verified |
| CONTA-05 | P1: Criar a conta | Execute | Verified |
| CONTA-06 | P1: Criar a conta | Execute | Verified |
| CONTA-07 | P1: Criar a conta | Execute | Verified |
| CONTA-08 | P1: Criar a conta | Execute | Verified |
| CONTA-09 | P1: Criar a conta | Execute | Verified |
| CONTA-10 | P1: Criar a conta | Execute | Verified |
| CONTA-11 | P1: Criar a conta | Execute | Verified |
| CONTA-12 | P1: Entrar e sair | Execute | Verified |
| CONTA-13 | P1: Entrar e sair | Execute | Verified |
| CONTA-14 | P1: Entrar e sair | Execute | Verified |
| CONTA-15 | P1: Entrar e sair | Execute | Verified |
| CONTA-16 | P1: Entrar e sair | Execute | Verified |
| CONTA-17 | P1: Entrar e sair | Execute | Verified |
| CONTA-18 | P1: Entrar e sair | Execute | Verified |
| CONTA-19 | P1: Entrar e sair | Execute | Verified |
| CONTA-20 | P1: Entrar e sair | Execute | Verified |
| CONTA-21 | P1: Recuperar a senha | Execute | Verified |
| CONTA-22 | P1: Recuperar a senha | Execute | Verified |
| CONTA-23 | P1: Recuperar a senha | Execute | Verified |
| CONTA-24 | P1: Recuperar a senha | Execute | Verified |
| CONTA-25 | P1: Recuperar a senha | Execute | Verified |
| CONTA-26 | P1: Ver meus pedidos | Execute | Verified |
| CONTA-27 | P1: Ver meus pedidos | Execute | Verified |
| CONTA-28 | P1: Ver meus pedidos | Execute | Verified |
| CONTA-29 | P1: Ver meus pedidos | Execute | Verified |
| CONTA-30 | P1: Ver meus pedidos | Execute | Verified |
| CONTA-31 | P1: Ver meus pedidos | Execute | Verified |
| CONTA-32 | P1: Ver meus pedidos | Execute | Verified |
| CONTA-33 | P1: Ver meus pedidos | Execute | Verified |
| CONTA-34 | P1: Comprar logada | Execute | Verified |
| CONTA-35 | P1: Comprar logada | Execute | Verified |
| CONTA-36 | P1: Comprar logada | Execute | Verified |
| CONTA-37 | P1: Comprar logada | Execute | Verified |
| CONTA-38 | P1: Comprar logada | Execute | Verified |
| CONTA-39 | P2: Editar dados | Execute | Verified |
| CONTA-40 | P2: Editar dados | Execute | Verified |
| CONTA-41 | P2: Editar dados | Execute | Verified |
| CONTA-42 | P2: Editar dados | Execute | Verified |
| CONTA-43 | P2: Editar dados | Execute | Verified |
| CONTA-44 | P2: Trocar a senha | Execute | Verified |
| CONTA-45 | P2: Trocar a senha | Execute | Verified |
| CONTA-46 | P2: Trocar a senha | Execute | Verified |
| CONTA-47 | P2: Excluir a conta | Execute | Verified |
| CONTA-48 | P2: Excluir a conta | Execute | Verified |
| CONTA-49 | P2: Excluir a conta | Execute | Verified |
| CONTA-50 | P2: Excluir a conta | Execute | Verified |
| CONTA-51 | Edge cases | Execute | Verified |
| CONTA-52 | Edge cases | Execute | Verified |
| CONTA-53 | Edge cases | Execute | Verified |
| CONTA-54 | Edge cases | Execute | Verified |
| CONTA-55 | Edge cases | Execute | Verified |
| CONTA-56 | Edge cases | Execute | Verified |
| CONTA-57 | Edge cases | Execute | Verified |

**Coverage:** 57 total, 0 mapped to tasks, 57 unmapped ⚠️ (mapeados na fase de tarefas)

---

## Implicit-Requirement Dimensions

| Dimension | Coverage |
| --------- | -------- |
| Input validation & bounds | CONTA-04 a CONTA-07, CONTA-25, CONTA-40 a CONTA-42 |
| Failure / partial-failure states | CONTA-09, CONTA-24, CONTA-38, CONTA-51 |
| Idempotency / retry / duplicate handling | CONTA-03 (e-mail duplicado), CONTA-09 e CONTA-24 (link usado), CONTA-41 (CPF duplicado) |
| Auth boundaries & rate limits | CONTA-10, CONTA-16, CONTA-18, CONTA-26, CONTA-31, CONTA-33, CONTA-53 |
| Concurrency / ordering | N/A because cada conta só altera os próprios dados; o vínculo do pedido acontece na criação já transacional do checkout |
| Data lifecycle / expiry | CONTA-18 (30 dias), CONTA-47 e CONTA-48 (exclusão e guarda dos pedidos) |
| Observability | CONTA-51, CONTA-52, CONTA-54, CONTA-57 |
| External-dependency failure | CONTA-51, CONTA-52 |
| State-transition integrity | CONTA-08, CONTA-12, CONTA-14 (só conta confirmada entra) |

---

## Success Criteria

- [ ] Uma pessoa nova cria a conta, confirma o e-mail, entra e vê "Minha conta" sem ajuda
- [ ] Um pedido feito logada e um feito como convidada com o mesmo e-mail aparecem na lista
- [ ] Nenhuma resposta das rotas de conta contém `publicToken` ou `paymentCheckoutId`
- [ ] Compra sem conta continua passando nos testes atuais do checkout
