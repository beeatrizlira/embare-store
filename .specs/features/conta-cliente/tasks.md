# Conta da cliente — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/conta-cliente/design.md`
**Status**: Approved
**Branch**: `feat/conta-cliente` (local; push só com autorização)

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `.specs/STATE.md` AD-005 (Vitest; unitários com fakes; integração em Postgres real; frontend com Vitest + Testing Library), AD-006 (TypeScript estrito em `src/modules`), `backend/vitest.config.ts`, `backend/vitest.integration.config.ts`, `frontend/vitest.config.ts`. Amostras: `backend/src/modules/order-emails/**/*.test.ts`, `backend/tests/integration/order-emails-flow.int.test.ts`, `frontend/src/app/api/search/products/route.test.ts`, `frontend/src/app/colecoes/[slug]/page.test.tsx`, `frontend/src/components/CustomerDataForm/index.test.tsx`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Domínio (`modules/accounts/domain`) | unit | Todos os ramos; 1:1 com os ACs; limites exatos (7/8/72/73, 1 h, 7 dias) | `backend/src/modules/accounts/domain/*.test.ts` | `npm run test:unit` |
| Aplicação (`modules/accounts/application`) | unit | Todos os ramos com fakes; 1:1 com os ACs; logs exatos e sem dado pessoal | `backend/src/modules/accounts/application/*.test.ts` | `npm run test:unit` |
| Container | unit | Avisos e escolha do envio | `backend/src/modules/accounts/infrastructure/*.test.ts` | `npm run test:unit` |
| Adaptadores Strapi, bootstrap e rotas | integration | Consultas em Postgres real; todas as rotas: sucesso, cada erro do design, limitador, permissões, chaves exatas da resposta | `backend/tests/integration/accounts-*.int.test.ts` | `flock <lock> npm run test:integration` |
| Frontend: lib, serviços, route handlers | unit | Cada ramo; cookie, Origin, 401/429/503, JWT nunca na resposta | `frontend/src/**/*.test.ts` | `npm test` |
| Frontend: páginas e componentes | unit (Testing Library) | Textos exatos da spec, navegação, estados vazio e de erro, `aria-*` e foco | `frontend/src/**/*.test.tsx` | `npm test` |

## Gate Check Commands

> Generated from codebase - confirm before Execute. Backend roda em `backend/`, frontend em `frontend/`. `<lock>` = `/tmp/claude-1000/s/752083685494/scratchpad/integration.lock`.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick (backend) | Tarefas de backend só com unitários | `npm run typecheck && npm run test:unit` |
| Full (backend) | Tarefas de backend com integração | `npm run typecheck && npm run test:unit && flock <lock> npm run test:integration` |
| Build (backend) | Última tarefa do backend | Full (backend) + `npm run build` |
| Quick (frontend) | Tarefas de frontend | `npm run typecheck && npm run lint && npm test` |
| Build (frontend) | Última tarefa | Quick (frontend) + `npm run build` |

---

## Execution Plan

Fases em sequência; tarefas em ordem dentro de cada fase.

### Phase 1: Domínio do backend

```
T1 → T2 → T3 → T4 → T5
```

### Phase 2: Casos de uso de acesso

```
T5 → T6 → T7 → T8 → T9 → T10 → T11
```

### Phase 3: Casos de uso da conta logada

```
T11 → T12 → T13 → T14 → T15
```

### Phase 4: Infraestrutura do backend

```
T15 → T16 → T17 → T18 → T19 → T20 → T21 → T22
```

### Phase 5: Base do frontend

```
T22 → T23 → T24 → T25 → T26 → T27 → T28 → T29 → T30
```

### Phase 6: Páginas públicas

```
T30 → T31 → T32 → T33 → T34 → T35 → T36
```

### Phase 7: Minha conta

```
T36 → T37 → T38 → T39 → T40 → T41 → T42 → T43
```

### Phase 8: Checkout com conta

```
T43 → T44 → T45
```

---

## Task Breakdown

### T1: Regras de nome, e-mail e senha

**What**: `normalizeEmail`, `validateRegistration` e `validateNewPassword` com códigos de erro por campo.
**Where**: `backend/src/modules/accounts/domain/credentials.ts`
**Depends on**: None
**Reuses**: `modules/checkout/domain` (estilo de funções puras)
**Requirement**: CONTA-04, CONTA-05, CONTA-06, CONTA-07, CONTA-25

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Senha com 7 caracteres → `password_too_short`; com 8 → válida; com 72 → válida; com 73 → `password_too_long`
- [x] Senha com 72 caracteres mas mais de 72 bytes em UTF-8 → `password_too_long`
- [x] E-mail com espaços e maiúsculas normalizado; formato inválido → `invalid_email`
- [x] Nome vazio ou só espaços → `required`
- [x] Confirmação diferente → `passwords_differ`
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): valida nome, e-mail e senha do cadastro`

---

### T2: Token dos links com validade e hash

**What**: `createLinkToken`, `parseLinkToken` e `hashLinkToken`.
**Where**: `backend/src/modules/accounts/domain/link-token.ts`
**Depends on**: T1
**Reuses**: -
**Requirement**: CONTA-09, CONTA-24

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Token dentro do prazo aceito; um segundo depois do prazo recusado
- [x] Formato errado, data futura e data não numérica recusados
- [x] Hash muda quando a data do token é alterada
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria o token dos links com validade e hash`

---

### T3: Validação dos dados da cliente

**What**: `validateProfile` com nome, telefone, CPF com dígitos verificadores e endereço com CEP, campos obrigatórios e UF.
**Where**: `backend/src/modules/accounts/domain/profile.ts`
**Depends on**: T2
**Reuses**: Regras de `frontend/src/hooks/useCpfValidation.ts`
**Requirement**: CONTA-40, CONTA-42

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] CPF válido aceito; dígito verificador errado e CPF de dígitos repetidos recusados
- [x] Telefone com 9 e 12 dígitos recusado; 10 e 11 aceitos
- [x] CEP sem 8 dígitos, UF fora das 27 siglas e campo obrigatório vazio recusados
- [x] Complemento vazio aceito; saída normalizada só com dígitos em CPF, telefone e CEP
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): valida os dados e o endereço da cliente`

---

### T4: Visão dos pedidos da cliente

**What**: Tipos `CustomerOrderSummary` e `CustomerOrderDetail` e `toOrderDetail`, que monta o detalhe só com os campos permitidos.
**Where**: `backend/src/modules/accounts/domain/customer-order-view.ts`
**Depends on**: T3
**Reuses**: `formatAddressLines` de `modules/orders/domain/shipping-address.ts`
**Requirement**: CONTA-28, CONTA-30, CONTA-32

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Detalhe tem exatamente as chaves do design
- [x] Linha com `publicToken`, `paymentCheckoutId`, `notes`, `metadata`, CPF e telefone no endereço não vaza nenhum deles
- [x] Código de rastreio nulo quando o pedido não foi enviado
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): monta a visão dos pedidos da cliente`

---

### T5: E-mails de conta

**What**: `buildConfirmationEmail` e `buildPasswordResetEmail` com assunto, HTML e texto.
**Where**: `backend/src/modules/accounts/domain/account-emails.ts`
**Depends on**: T4
**Reuses**: `renderEmail` e `escapeHtml` de `modules/order-emails/domain`
**Requirement**: CONTA-02, CONTA-22, CONTA-56

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Assuntos exatos da spec
- [x] HTML e texto contêm o link inteiro e o rodapé "Embare Pearls"
- [x] Link com caracteres especiais sai escapado no HTML
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): monta os e-mails de confirmação e de nova senha`

---

### T6: Cadastro

**What**: Portas do módulo, fakes em memória e `RegisterAccount`.
**Where**: `backend/src/modules/accounts/application/register-account.ts`
**Depends on**: T5
**Reuses**: Fakes no estilo de `modules/order-emails/application/testing/fakes.ts`
**Requirement**: CONTA-01, CONTA-02, CONTA-03, CONTA-10, CONTA-51, CONTA-54

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cria a conta não confirmada, cria a cliente com o nome e envia o e-mail com `{storePublicUrl}/confirmar-email?confirmation=…`
- [x] Banco guarda só o hash do token
- [x] E-mail já usado → `EmailTaken` sem enviar nada
- [x] Dados inválidos → `ValidationFailed` com os campos, sem criar nada
- [x] Falha no envio → sucesso com o log `[email] conta {id}: falha ao enviar confirmação (…)`
- [x] Nenhum log contém e-mail, senha ou token
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): cadastra a conta e envia a confirmação por e-mail`

---

### T7: Confirmação do e-mail

**What**: `ConfirmEmail`: aceita token de até 7 dias, confirma e apaga o hash.
**Where**: `backend/src/modules/accounts/application/confirm-email.ts`
**Depends on**: T6
**Reuses**: Portas da T6
**Requirement**: CONTA-08, CONTA-09

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Token válido confirma a conta e apaga o hash
- [x] Segundo uso → `InvalidLink`
- [x] Token com mais de 7 dias → `InvalidLink` sem confirmar
- [x] Token desconhecido → `InvalidLink`
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): confirma o e-mail pelo link de 7 dias`

---

### T8: Reenvio da confirmação

**What**: `ResendConfirmation`: troca o hash e reenvia só para conta não confirmada e não bloqueada.
**Where**: `backend/src/modules/accounts/application/resend-confirmation.ts`
**Depends on**: T7
**Reuses**: Portas da T6
**Requirement**: CONTA-15

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Conta pendente recebe novo e-mail e o link antigo deixa de valer
- [x] Conta inexistente, confirmada ou bloqueada → sucesso sem e-mail
- [x] Falha no envio vira log e sucesso
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): reenvia o link de confirmação para conta pendente`

---

### T9: Login

**What**: `LogIn`: confere a senha, a confirmação e o bloqueio e emite o JWT.
**Where**: `backend/src/modules/accounts/application/log-in.ts`
**Depends on**: T8
**Reuses**: Portas da T6
**Requirement**: CONTA-12, CONTA-13, CONTA-14

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Conta confirmada com senha certa → JWT
- [x] E-mail desconhecido, senha errada e conta bloqueada → `InvalidCredentials`
- [x] Conta não confirmada com senha certa → `NotConfirmed`
- [x] Conta não confirmada com senha errada → `InvalidCredentials`
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): entra com e-mail e senha e emite o jwt`

---

### T10: Pedido de nova senha

**What**: `RequestPasswordReset`: grava o hash e envia o e-mail com `{storePublicUrl}/redefinir-senha?code=…`.
**Where**: `backend/src/modules/accounts/application/request-password-reset.ts`
**Depends on**: T9
**Reuses**: Portas da T6
**Requirement**: CONTA-21, CONTA-22, CONTA-51

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Conta existente recebe o e-mail com o link
- [x] Conta inexistente ou bloqueada → sucesso sem e-mail e sem gravar nada
- [x] Falha no envio vira log `[email] conta {id}: falha ao enviar nova senha (…)` e sucesso
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): envia o link para criar nova senha`

---

### T11: Nova senha pelo link

**What**: `ResetPassword`: aceita código de até 1 hora, troca a senha e apaga o hash.
**Where**: `backend/src/modules/accounts/application/reset-password.ts`
**Depends on**: T10
**Reuses**: Portas da T6
**Requirement**: CONTA-23, CONTA-24, CONTA-25

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Código válido troca a senha e apaga o hash
- [x] Segundo uso, código vencido ou desconhecido → `InvalidLink` sem trocar a senha
- [x] Senhas diferentes ou fora de 8–72 → `ValidationFailed` sem consumir o código
- [x] Não confirma a conta
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): troca a senha pelo link de 1 hora`

---

### T12: Trocar a senha

**What**: `ChangePassword`: confere a senha atual, recusa senha igual e emite JWT novo.
**Where**: `backend/src/modules/accounts/application/change-password.ts`
**Depends on**: T11
**Reuses**: Portas da T6
**Requirement**: CONTA-44, CONTA-45, CONTA-46

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Senha atual certa e nova válida → senha trocada e JWT novo
- [x] Senha atual errada → `WrongPassword`
- [x] Nova igual à atual → `SamePassword`
- [x] Nova inválida → `ValidationFailed`
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): troca a senha conferindo a atual`

---

### T13: Excluir a conta

**What**: `DeleteAccount`: confere a senha e apaga conta e cliente.
**Where**: `backend/src/modules/accounts/application/delete-account.ts`
**Depends on**: T12
**Reuses**: Portas da T6
**Requirement**: CONTA-47, CONTA-48, CONTA-49, CONTA-57

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Senha certa → conta e cliente apagados e log `[conta] conta {id} excluída`
- [x] Senha errada → `WrongPassword` sem apagar nada
- [x] Pedidos do fake continuam existindo sem vínculo
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): exclui a conta conferindo a senha`

---

### T14: Perfil da cliente

**What**: `GetProfile` e `UpdateProfile`.
**Where**: `backend/src/modules/accounts/application/manage-profile.ts`
**Depends on**: T13
**Reuses**: `validateProfile` da T3
**Requirement**: CONTA-34, CONTA-39, CONTA-40, CONTA-41, CONTA-43

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Perfil devolvido com o e-mail da conta
- [x] Atualização válida grava nome, telefone, CPF e endereço normalizados
- [x] Dado inválido → `ValidationFailed` sem gravar
- [x] CPF de outra conta → `CpfTaken`
- [x] Campos fora da lista (data de nascimento, endereço de cobrança) ignorados
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): lê e atualiza os dados da cliente`

---

### T15: Pedidos da cliente

**What**: `ListMyOrders` e `GetMyOrder`.
**Where**: `backend/src/modules/accounts/application/my-orders.ts`
**Depends on**: T14
**Reuses**: `customer-order-view` da T4
**Requirement**: CONTA-27, CONTA-29, CONTA-30, CONTA-31

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Lista paginada com 10 por página, página inválida vira 1
- [x] Detalhe de pedido de outra pessoa ou inexistente → `NotFound`
- [x] Repassa ao repositório o id e o e-mail da conta
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): lista e detalha os pedidos da cliente`

---

### T16: Usuárias no Strapi

**What**: `StrapiUserAccounts` sobre o users-permissions.
**Where**: `backend/src/modules/accounts/infrastructure/strapi/user-accounts.ts`
**Depends on**: T15
**Reuses**: Serviço `user` do users-permissions
**Requirement**: CONTA-01, CONTA-03, CONTA-08, CONTA-48

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cria usuária local, papel Authenticated, `username = email`, senha em hash
- [x] E-mail repetido → `EmailTakenError`, inclusive em dois cadastros simultâneos
- [x] Busca por hash de confirmação e de nova senha
- [x] `deleteWithProfile` apaga cliente e usuária na mesma transação e mantém o pedido com `cliente` nulo
- [x] Gate Full (backend) passa, sem testes removidos

**Tests**: integration
**Gate**: Full (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): guarda as usuárias no users-permissions`

---

### T17: Perfis no Strapi

**What**: `StrapiCustomerProfiles` sobre `api::cliente.cliente`.
**Where**: `backend/src/modules/accounts/infrastructure/strapi/customer-profiles.ts`
**Depends on**: T16
**Reuses**: Lifecycles de `src/api/cliente`
**Requirement**: CONTA-01, CONTA-39, CONTA-41

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cria a cliente com o nome no cadastro
- [x] Lê e grava o endereço no formato do design
- [x] CPF de outra cliente → `CpfTakenError`
- [x] `get` cria a cliente vazia quando falta
- [x] Gate Full (backend) passa, sem testes removidos

**Tests**: integration
**Gate**: Full (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): guarda os dados da cliente no cliente do strapi`

---

### T18: Pedidos da cliente no Strapi

**What**: `StrapiCustomerOrders` com o filtro por cliente ou por e-mail sem cliente.
**Where**: `backend/src/modules/accounts/infrastructure/strapi/customer-orders.ts`
**Depends on**: T17
**Reuses**: `StrapiAdminOrderRepository` (campos e `formatAddressLines`)
**Requirement**: CONTA-27, CONTA-30, CONTA-32

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Lista pedido vinculado e pedido de convidada com o mesmo e-mail em outra caixa
- [x] Não lista pedido de convidada de outro e-mail nem pedido vinculado a outra cliente com o mesmo e-mail
- [x] Ordena do mais recente ao mais antigo e pagina
- [x] Detalhe por número com só as chaves permitidas
- [x] Gate Full (backend) passa, sem testes removidos

**Tests**: integration
**Gate**: Full (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): lê os pedidos da cliente no strapi`

---

### T19: Configuração do Strapi no bootstrap

**What**: `configureAccounts`: configurações avançadas, papel Public sem `auth.*`, papel Authenticated com as permissões da spec.
**Where**: `backend/src/modules/accounts/infrastructure/strapi/configure-accounts.ts`
**Depends on**: T18
**Reuses**: -
**Requirement**: CONTA-53

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Depois de rodar: `POST /api/auth/local/register`, `/api/auth/local` e `/api/auth/forgot-password` respondem 403
- [x] Papel Authenticated tem exatamente as permissões do design
- [x] Rodar duas vezes não duplica permissões
- [x] Gate Full (backend) passa, sem testes removidos

**Tests**: integration
**Gate**: Full (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): configura o users-permissions pelo código`

---

### T20: Composição do módulo

**What**: `buildAccountsModule`, `accountEmailWarnings`, segredos com `crypto` e JWT do Strapi; bootstrap chama `configureAccounts` e registra os avisos.
**Where**: `backend/src/modules/accounts/infrastructure/container.ts`
**Depends on**: T19
**Reuses**: `readEmailConfig` de `modules/order-emails/infrastructure/container.ts`
**Requirement**: CONTA-52, CONTA-53

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Sem `RESEND_API_KEY` ou `EMAIL_FROM` → aviso `[email] e-mails de conta desligados: falta {VAR}` e envio desligado
- [x] Com a configuração → envio pelo `ResendEmailSender`
- [x] `src/index.ts` roda `configureAccounts` e os avisos
- [x] Gate Quick (backend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): monta o módulo de contas e configura no bootstrap`

---

### T21: Rotas `/api/conta`

**What**: Rotas e controller de cadastro, confirmação, reenvio, login, esqueci a senha, nova senha, trocar senha e excluir, com o limitador nas rotas públicas.
**Where**: `backend/src/api/conta/controllers/conta.ts`
**Depends on**: T20
**Reuses**: Padrão de `src/api/pedido` (controller fino); middleware `plugin::users-permissions.rateLimit`
**Requirement**: CONTA-01, CONTA-03, CONTA-08, CONTA-09, CONTA-10, CONTA-12, CONTA-13, CONTA-14, CONTA-15, CONTA-16, CONTA-21, CONTA-23, CONTA-24, CONTA-44, CONTA-47, CONTA-49, CONTA-51, CONTA-54

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Fluxo completo com o Resend falso: cadastro → link do e-mail → confirmar → entrar → JWT aceito em `/clientes/me`
- [x] Códigos e status HTTP de cada erro do design
- [x] Campo extra no cadastro (`role`, `confirmed`) não muda a conta criada
- [x] Sexta tentativa de login em 5 minutos → 429
- [x] Esqueci a senha → link → nova senha → entrar com a nova
- [x] Trocar senha e excluir exigem token
- [x] Logs sem dado pessoal (`expectNoPersonalData`)
- [x] Gate Full (backend) passa, sem testes removidos

**Tests**: integration
**Gate**: Full (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): expõe as rotas de conta em /api/conta`

---

### T22: `/clientes/me` e `/me/pedidos` pelo módulo

**What**: Controllers de `cliente` e `pedido` passam a delegar a `GetProfile`, `UpdateProfile`, `ListMyOrders` e `GetMyOrder`; `/me/pedidos/:orderNumber`; saem as cópias de `getOrCreateClienteByUserId` dos controllers.
**Where**: `backend/src/api/pedido/controllers/pedido.ts`
**Depends on**: T21
**Reuses**: Casos de uso das T14 e T15
**Requirement**: CONTA-27, CONTA-31, CONTA-32, CONTA-33, CONTA-39, CONTA-41, CONTA-42

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Resposta do detalhe tem exatamente as chaves permitidas (sem `publicToken`)
- [x] Pedido de outra conta → 404 igual ao inexistente
- [x] Sem token → 401 ou 403
- [x] `PUT /clientes/me` com endereço inválido → 400 sem gravar
- [x] Permissões vêm do bootstrap, sem inserção manual no teste
- [x] Gate Build (backend) passa, sem testes removidos

**Tests**: integration
**Gate**: Build (backend)
**Status**: ✅ Done
**Commit**: `feat(conta): serve /clientes/me e /me/pedidos pelo módulo de contas`

---

### T23: Cookie da sessão

**What**: `getSessionToken`, `setSessionToken` e `clearSession` com as opções do design.
**Where**: `frontend/src/lib/session.ts`
**Depends on**: T22
**Reuses**: -
**Requirement**: CONTA-18, CONTA-19

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cookie `embare_sessao` com `httpOnly`, `sameSite=lax`, `path=/`, 30 dias
- [x] `secure` só em produção
- [x] `clearSession` apaga o cookie
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): guarda a sessão num cookie httpOnly no servidor do next`

---

### T24: Chamadas ao Strapi pelo servidor

**What**: `strapiServerFetch` com Bearer opcional, `cache: 'no-store'` e erro `unavailable` quando o Strapi não responde.
**Where**: `frontend/src/lib/strapi-server.ts`
**Depends on**: T23
**Reuses**: Base URL de `src/services/Strapi/*`
**Requirement**: CONTA-33

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Envia `Authorization: Bearer` só com token
- [x] Repassa status e JSON
- [x] Falha de rede → `{ status: 503, error: 'unavailable' }`
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): chama o strapi pelo servidor do next com bearer opcional`

---

### T25: Mensagens da conta

**What**: Mapa código → texto da spec e `fieldMessage`.
**Where**: `frontend/src/services/account/messages.ts`
**Depends on**: T24
**Reuses**: -
**Requirement**: CONTA-03, CONTA-04, CONTA-05, CONTA-06, CONTA-07, CONTA-13, CONTA-14, CONTA-16, CONTA-25, CONTA-41, CONTA-45, CONTA-46, CONTA-49

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cada código do design tem o texto exato da spec
- [x] Código desconhecido → mensagem genérica
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): traduz os códigos de erro da conta para os textos da spec`

---

### T26: Caminho de volta seguro

**What**: `safeReturnPath(raw)` aceita só caminhos internos.
**Where**: `frontend/src/services/account/return-path.ts`
**Depends on**: T25
**Reuses**: -
**Requirement**: CONTA-17

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `/carrinho` aceito; `//site.com`, `https://site.com`, `/\site.com`, vazio e nulo → `/minha-conta`
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): aceita no voltar só caminhos do próprio site`

---

### T27: Campo de formulário acessível

**What**: `Field` com rótulo, `aria-invalid` e `aria-describedby`, e `useFocusFirstError`.
**Where**: `frontend/src/components/AccountForm/Field.tsx`
**Depends on**: T26
**Reuses**: Estilo de `CustomerDataForm`
**Requirement**: CONTA-55

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Campo com erro tem `aria-invalid=true` e `aria-describedby` apontando para a mensagem
- [x] Depois do envio com erro o foco vai para o primeiro campo inválido
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria o campo acessível e o foco no primeiro erro`

---

### T28: Encaminhamento dos route handlers

**What**: `forwardToStrapi`: confere `Origin`, repassa o corpo permitido, traduz a resposta em `{ ok }` ou `{ error, fields }` e trata 429 e 503.
**Where**: `frontend/src/app/api/conta/forward.ts`
**Depends on**: T27
**Reuses**: `strapiServerFetch` da T24
**Requirement**: CONTA-16, CONTA-18

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `Origin` de outro site → 403 sem chamar o Strapi
- [x] 429 do Strapi → `{ error: 'rate_limited' }`
- [x] Resposta nunca contém o JWT
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): encaminha os pedidos dos route handlers ao strapi`

---

### T29: Route handlers públicos

**What**: `/api/conta/cadastro`, `confirmar`, `reenviar-confirmacao`, `esqueci-senha` e `nova-senha` sobre `forwardToStrapi`.
**Where**: `frontend/src/app/api/conta/cadastro/route.ts`
**Depends on**: T28
**Reuses**: `forwardToStrapi` da T28
**Requirement**: CONTA-01, CONTA-08, CONTA-15, CONTA-21, CONTA-23

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cada rota repassa só os campos dela para a rota certa do Strapi
- [x] Erros de campo chegam como `{ error: 'validation', fields }`
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria os route handlers públicos da conta`

---

### T30: Entrar e sair

**What**: `/api/conta/entrar` grava o cookie; `/api/conta/sair` apaga e redireciona; `/api/conta/sessao` diz se há cookie.
**Where**: `frontend/src/app/api/conta/entrar/route.ts`
**Depends on**: T29
**Reuses**: `session.ts` da T23
**Requirement**: CONTA-12, CONTA-18, CONTA-19, CONTA-26

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Login certo grava o cookie e devolve `{ ok: true }` sem JWT
- [x] Login errado não grava cookie
- [x] `GET /api/conta/sair?voltar=/minha-conta/dados` apaga o cookie e redireciona para `/entrar?voltar=/minha-conta/dados` (validado)
- [x] `POST /api/conta/sair` apaga o cookie e redireciona para `/`
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria entrar, sair e sessão nos route handlers`

---

### T31: Página de cadastro

**What**: `/cadastro` com nome, e-mail, senha, texto de consentimento e estado de sucesso.
**Where**: `frontend/src/app/cadastro/page.tsx`
**Depends on**: T30
**Reuses**: `Field` da T27, mensagens da T25
**Requirement**: CONTA-01, CONTA-03, CONTA-04, CONTA-05, CONTA-06, CONTA-07, CONTA-11, CONTA-55

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Envio válido mostra "Enviamos um link de confirmação para {e-mail}…"
- [x] Validação no navegador com as mensagens da spec antes de enviar
- [x] `email_taken` mostra a mensagem com links para entrar e recuperar a senha
- [x] Texto de consentimento com os dois links
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria a página de cadastro com validação e consentimento`

---

### T32: Página de confirmação

**What**: `/confirmar-email` confirma no servidor e redireciona, ou mostra o erro com o botão de reenviar.
**Where**: `frontend/src/app/confirmar-email/page.tsx`
**Depends on**: T31
**Reuses**: `strapiServerFetch` da T24
**Requirement**: CONTA-08, CONTA-09, CONTA-15

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Token válido → redirect para `/entrar?confirmado=1`
- [x] Token inválido → "Link de confirmação inválido ou já usado." e formulário de reenvio
- [x] Sem token → mesma mensagem de inválido
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria a página de confirmação do e-mail com reenvio`

---

### T33: Página de login

**What**: `/entrar` com mensagens de `?confirmado`, `?senha`, `?excluida`, reenvio para conta não confirmada e `voltar`.
**Where**: `frontend/src/app/entrar/page.tsx`
**Depends on**: T32
**Reuses**: `Field`, mensagens, `safeReturnPath`
**Requirement**: CONTA-12, CONTA-13, CONTA-14, CONTA-15, CONTA-16, CONTA-17, CONTA-55

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Login certo navega para `voltar` validado ou `/minha-conta`
- [x] Mensagens exatas de credenciais erradas, conta não confirmada e excesso de tentativas
- [x] Botão de reenviar mostra a mensagem neutra
- [x] Links para cadastro e esqueci a senha
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria a página de login com reenvio e caminho de volta`

---

### T34: Página de esqueci a senha

**What**: `/esqueci-senha` com a mensagem neutra depois do envio.
**Where**: `frontend/src/app/esqueci-senha/page.tsx`
**Depends on**: T33
**Reuses**: `Field`, mensagens
**Requirement**: CONTA-21, CONTA-16

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Qualquer e-mail válido mostra "Se houver uma conta com este e-mail…"
- [x] E-mail inválido mostra o erro do campo sem enviar
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria a página de esqueci a senha com mensagem neutra`

---

### T35: Página de nova senha

**What**: `/redefinir-senha` com senha e confirmação.
**Where**: `frontend/src/app/redefinir-senha/page.tsx`
**Depends on**: T34
**Reuses**: `Field`, mensagens
**Requirement**: CONTA-23, CONTA-24, CONTA-25

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Sucesso navega para `/entrar?senha=1`
- [x] `invalid_link` mostra a mensagem com link para `/esqueci-senha`
- [x] Senhas diferentes mostram "As senhas não são iguais." sem enviar
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria a página de nova senha com confirmação`

---

### T36: Ícone de conta no cabeçalho

**What**: `Header` consulta `/api/conta/sessao` e liga o ícone a `/minha-conta` ou `/entrar`.
**Where**: `frontend/src/components/Header/index.tsx`
**Depends on**: T35
**Reuses**: -
**Requirement**: CONTA-20

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Com sessão: link `/minha-conta` com nome acessível "Minha conta"
- [x] Sem sessão ou erro na consulta: link `/entrar` com nome acessível "Entrar"
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): liga o ícone de conta do cabeçalho à sessão`

---

### T37: Route handlers da conta logada

**What**: `/api/conta/perfil` (GET/PUT), `trocar-senha` (grava o JWT novo) e `excluir` (apaga o cookie).
**Where**: `frontend/src/app/api/conta/perfil/route.ts`
**Depends on**: T36
**Reuses**: `forwardToStrapi`, `session.ts`
**Requirement**: CONTA-39, CONTA-44, CONTA-47

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Sem cookie → 401 sem chamar o Strapi
- [x] Trocar senha com sucesso troca o cookie
- [x] Excluir com sucesso apaga o cookie
- [x] Erros de campo repassados
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria as rotas de perfil, troca de senha e exclusão`

---

### T38: Layout de Minha conta

**What**: `/minha-conta/layout.tsx` confere a sessão no Strapi, monta o menu e manda para o login quando a sessão falta ou vence.
**Where**: `frontend/src/app/minha-conta/layout.tsx`
**Depends on**: T37
**Reuses**: `strapiServerFetch`, `session.ts`
**Requirement**: CONTA-26

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Sem cookie → redirect para `/entrar?voltar={caminho}`
- [x] 401 do Strapi → redirect para `/api/conta/sair?voltar={caminho}`
- [x] Com sessão: menu Pedidos, Meus dados, Senha, Excluir conta e botão Sair
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria o layout de minha conta e a guarda da sessão`

---

### T39: Lista de pedidos

**What**: `/minha-conta` com a lista paginada e o estado vazio.
**Where**: `frontend/src/app/minha-conta/page.tsx`
**Depends on**: T38
**Reuses**: `Pagination`, rótulos de status copiados do admin
**Requirement**: CONTA-27, CONTA-28, CONTA-29

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Cada linha com número, data dd/mm/aaaa, rótulo do status, total em R$ e link
- [x] Sem pedidos: "Você ainda não tem pedidos." com link "Ver produtos"
- [x] `?pagina=2` pede a página 2
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria a lista paginada de pedidos em minha conta`

---

### T40: Detalhe do pedido

**What**: `/minha-conta/pedidos/[numero]` com todos os campos de CONTA-30 e `notFound()`.
**Where**: `frontend/src/app/minha-conta/pedidos/[numero]/page.tsx`
**Depends on**: T39
**Reuses**: Formatação de preço de `src/utils/price.ts`
**Requirement**: CONTA-30, CONTA-31

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Mostra itens, valores, descontos só quando houver, endereço, serviço com prazo e rastreio quando houver
- [x] 404 do backend → "Pedido não encontrado." com status 404
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria o detalhe do pedido em minha conta`

---

### T41: Meus dados

**What**: `/minha-conta/dados` com nome, telefone, CPF e endereço, e-mail só leitura.
**Where**: `frontend/src/app/minha-conta/dados/page.tsx`
**Depends on**: T40
**Reuses**: `CustomerDataForm`, `AddressForm`, `useCpfValidation`
**Requirement**: CONTA-39, CONTA-40, CONTA-41, CONTA-43, CONTA-55

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Formulário preenchido com o perfil
- [x] Salvar mostra "Dados salvos."
- [x] Erros com as mesmas mensagens do carrinho; `cpf_taken` → "Este CPF já está em outra conta."
- [x] E-mail sem campo editável
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria a página meus dados com e-mail só leitura`

---

### T42: Trocar senha

**What**: `/minha-conta/senha` com senha atual, nova e confirmação.
**Where**: `frontend/src/app/minha-conta/senha/page.tsx`
**Depends on**: T41
**Reuses**: `Field`, mensagens
**Requirement**: CONTA-44, CONTA-45, CONTA-46, CONTA-55

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Sucesso mostra "Senha alterada." e mantém a página
- [x] Mensagens exatas de senha atual incorreta e senha igual
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria a página de trocar senha em minha conta`

---

### T43: Excluir conta

**What**: `/minha-conta/excluir` com o aviso e a senha.
**Where**: `frontend/src/app/minha-conta/excluir/page.tsx`
**Depends on**: T42
**Reuses**: `Field`, mensagens
**Requirement**: CONTA-47, CONTA-49, CONTA-50

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Aviso de que não pode ser desfeito e de que os pedidos ficam guardados
- [x] Sucesso navega para `/entrar?excluida=1` com "Sua conta foi excluída."
- [x] Senha errada → "Senha incorreta."
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(conta): cria a página de excluir conta com aviso e senha`

---

### T44: Checkout pelo servidor do Next

**What**: `POST /api/checkout` repassa ao Strapi com Bearer quando há sessão e grava o perfil depois do sucesso.
**Where**: `frontend/src/app/api/checkout/route.ts`
**Depends on**: T43
**Reuses**: `forwardToStrapi`, `session.ts`
**Requirement**: CONTA-35, CONTA-36, CONTA-38

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Com cookie, envia Bearer; sem cookie, envia sem
- [x] Sucesso com sessão → `PUT /clientes/me` com nome, telefone, CPF e endereço do pedido
- [x] Falha ao gravar o perfil não muda a resposta do checkout
- [x] Erro do checkout repassado sem gravar perfil
- [x] Gate Quick (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Quick (frontend)
**Status**: ✅ Done
**Commit**: `feat(checkout): repassa o checkout pelo servidor do next com a sessão`

---

### T45: Carrinho com a conta

**What**: `CheckoutFlow` preenche pelo perfil, trava o e-mail, mostra "Já tem conta? Entrar" sem sessão e chama `/api/checkout`; sai `updateCurrentCustomerProfile`.
**Where**: `frontend/src/components/CheckoutFlow/index.tsx`
**Depends on**: T44
**Reuses**: `CustomerDataForm`, `AddressForm`, `services/Strapi/Checkout.ts`
**Requirement**: CONTA-34, CONTA-37

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Com perfil: campos preenchidos e e-mail sem edição
- [x] Sem sessão: link `/entrar?voltar=/carrinho` e fluxo atual intacto
- [x] `createCheckoutSession` chama `/api/checkout`
- [x] Testes atuais do checkout continuam passando
- [x] Gate Build (frontend) passa, sem testes removidos

**Tests**: unit
**Gate**: Build (frontend)
**Status**: ✅ Done
**Commit**: `feat(checkout): preenche o carrinho pela conta e usa /api/checkout`

---
