# Conta da cliente — Validação

## Validation: conta-cliente - PASS

**Date**: 2026-12-28
**Spec**: `.specs/features/conta-cliente/spec.md` (CONTA-01 a CONTA-57; a premissa "Limite de tentativas", a premissa "Permissões e configurações do Strapi" e o CONTA-53 foram emendados em `d091c41`)
**Diff range**: `5f04de4..d091c41` (HEAD; branch `feat/conta-cliente`, 55 commits, 164 arquivos). Correções da rodada 2: `e6279c2..d091c41` (9 commits, 16 arquivos)
**Rodada**: 2 de no máximo 3
**Verifier**: sub-agente independente (autor ≠ verificador), evidence-or-zero
**Sensor**: camada ampliada (auth/segurança): 22 mutantes em worktree isolada, incluindo os 2 sobreviventes da rodada 1

**Verdict**: PASS

Resumo:

1. As 8 lacunas da rodada 1 (G1 a G8) estão fechadas, cada uma com teste ancorado na spec (tabela abaixo).
2. Os 57 ACs têm evidência `file:line` cuja asserção bate com o resultado que a spec define.
3. Os 2 sobreviventes da rodada 1 (F13 e F18) agora morrem. Dos 22 mutantes, 22 morreram e 0 sobreviveram.
4. Os 8 gates passaram na árvore real.

Ficam só observações não bloqueantes. A principal é o `Map` do limitador, que pode passar de `MAX_TRACKED_KEYS` (detalhes em N1).

---

## Lacunas da rodada 1

Caminhos abreviados: `BA` = `backend/src/modules/accounts`, `IT` = `backend/tests/integration`, `FE` = `frontend/src`.

| Gap | Correção | Evidência (`file:line` + asserção) | Estado |
| --- | -------- | ---------------------------------- | ------ |
| G1 limitador virava balde único da loja nas rotas sem e-mail | `594e5d3`: limitador próprio (`BA/infrastructure/http/attempt-limit.ts`, middleware `backend/src/api/conta/middlewares/attempt-limit.ts`), com chave `rota\|assunto\|sha256(valor)`: e-mail normalizado (cadastro, login, reenvio, esqueci), `confirmation`, `code` ou id da conta (excluir); valor ausente não gera chave. Spec emendada em `d091c41` | `IT/accounts-routes.int.test.ts:248-249`: 6 tokens diferentes → `[400 x6]`; o mesmo token → `[400 x5, 429]`. `:268-269`: o mesmo para `code`. `:258-259`: 6 confirmações sem token → `[400 x6]`, e a confirmação válida de outra cliente → `{ status: 200, body: { ok: true } }`. `:279-280`: a conta A no limite → `[401 x5, 429]`; a conta B → `401 wrong_password`. `:239-241`: e-mail com maiúsculas e espaços conta junto, outro e-mail segue livre, outra rota segue livre. Unitários em `BA/infrastructure/http/attempt-limit.test.ts:12,17-20,24,30,34-38,44,50-51,59-62` | ✅ Fechado (mutantes L1 a L9 mortos) |
| G2 `CartPage` sem teste; F13/F18 sobreviveram; o backend aceitava `customerEmail` do corpo com Bearer válido | `6dfd8d2`: `FE/components/CartPage/index.test.tsx`; o controller passa a usar `user?.email ?? payload.customerEmail` (`backend/src/api/pedido/controllers/pedido.ts:56`) | `FE/components/CartPage/index.test.tsx:97-99`: o e-mail da conta aparece, sem rótulo "E-mail de confirmacao" e sem `textbox`. `:104-105`: `body.customerEmail` e `recipient_address.email` são `'ana@exemplo.com'`, mesmo com outro e-mail digitado antes. `:112,118-119`: sem sessão, aparece o link `/entrar?voltar=/carrinho` e o pedido sai com o e-mail digitado. `IT/checkout-account.int.test.ts:63-67`: com Bearer válido e corpo `outra-pessoa@teste.local`, `order.customerEmail` é o e-mail da conta | ✅ Fechado (F13, F18, C1, C2 mortos) |
| G3 CONTA-38 sem evidência | `8588988` | `IT/checkout-account.int.test.ts:89-94`: com `Bearer token-invalido`, status 200, `customerEmail` é o enviado e `cliente` é nulo. `:98-107`: o mesmo com o JWT de uma conta excluída | ✅ Fechado (C4, C5 mortos) |
| G4 CONTA-35 parcial | `8205e92` | `IT/checkout-account.int.test.ts:75-83`: com o JWT de uma conta confirmada, `order.cliente?.id` é o `clienteId` da conta, e `GET /me/pedidos` devolve exatamente `[order.orderNumber]` | ✅ Fechado (C3 morto) |
| G5 CONTA-52 sem teste na inicialização; CONTA-53 sem redirecionamento | `2d1aaef` (testes); `d091c41` emenda o CONTA-53 (o redirecionamento sai da spec; entram "cadastro próprio do Strapi desligado" e "rotas `/api/auth/*` fechadas") | `backend/src/index.test.ts:28-29,39-40`: `app.bootstrap` registra exatamente `'[email] e-mails de conta desligados: falta RESEND_API_KEY'` ou `'… falta EMAIL_FROM'`, conforme a variável ausente. `IT/accounts-configure.int.test.ts:35-36,64-65`: logo depois do boot, `advanced` é `{ allow_register: false, email_confirmation: true }` e o papel Public não tem nenhuma ação `auth.*` | ✅ Fechado (B1, B2, B3 mortos) |
| G6 "Proxima" sem acento | `c409018` | `FE/components/Pagination/index.tsx:87` mostra "Próxima"; `FE/app/minha-conta/page.test.tsx:98` clica em `{ name: 'Próxima' }` | ✅ Fechado |
| G7 guarda por página sem rede de proteção | `ba16fa4` | `FE/app/minha-conta/pages-guard.test.ts:13-20`: acha as 5 páginas e exige `requireAccount(` em cada `page.tsx` de `/minha-conta`; os testes de cada página conferem o caminho (`FE/app/minha-conta/senha/page.test.tsx`, etc.) | ✅ Fechado (G1-mutante morto) |
| G8 sem `error.tsx` em `/minha-conta` | `572fb3f` | `FE/app/minha-conta/error.test.tsx:12-15`: `role="alert"` com "Não foi possível falar com a loja agora. Tente de novo.", a mensagem crua não aparece, e "Tentar de novo" chama `reset` uma vez | ✅ Fechado (E1 morto) |

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1–T5 Domínio do backend | ✅ Done | - |
| T6–T11 Casos de uso de acesso | ✅ Done | - |
| T12–T15 Casos de uso da conta logada | ✅ Done | - |
| T16–T22 Infraestrutura do backend | ✅ Done | limitador próprio desde `594e5d3` (G1) |
| T23–T30 Base do frontend | ✅ Done | - |
| T31–T36 Páginas públicas | ✅ Done | - |
| T37–T43 Minha conta | ✅ Done | guarda por página coberta por `pages-guard.test.ts`; `error.tsx` criado |
| T44–T45 Checkout com conta | ✅ Done | `CartPage` testado; controller usa o e-mail da conta |

---

## Spec-Anchored Acceptance Criteria

As citações foram conferidas em HEAD. As linhas de `IT/accounts-routes.int.test.ts` e `IT/accounts-configure.int.test.ts` mudaram na rodada 2 e foram recalculadas. Algumas citações da rodada 1 em `FE/app/api/conta/session-routes.test.ts` estavam com as linhas erradas e foram corrigidas.

| AC | Resultado definido pela spec | `file:line` + asserção | Result |
| -- | ---------------------------- | ---------------------- | ------ |
| CONTA-01 | Conta não confirmada, nome no cliente, texto "Enviamos um link de confirmação para {e-mail}. Abra o e-mail para ativar sua conta." | `IT/accounts-routes.int.test.ts:114-118`: `toEqual({ status: 200, body: { ok: true } })`, `toMatchObject({ confirmed: false, blocked: false, username: email })`, `cliente.fullName).toBe('Ana Teste')`. `FE/app/cadastro/RegisterForm.test.tsx:46-49`: `findByText('Enviamos um link de confirmação para maria@exemplo.com. Abra o e-mail para ativar sua conta.')` | ✅ PASS |
| CONTA-02 | Assunto "Confirme seu e-mail — Embare Pearls", link `{STORE_PUBLIC_URL}/confirmar-email?confirmation={token}` | `IT/accounts-routes.int.test.ts:120`: `toMatchObject({ from: FROM, to: [email], subject: 'Confirme seu e-mail — Embare Pearls' })`. Regex `:20` usado em `:125`. `BA/application/register-account.test.ts:55` (com `LINK_PATTERN` em `:18`) | ✅ PASS |
| CONTA-03 | "Já existe uma conta com este e-mail." + links `/entrar` e `/esqueci-senha`, sem nova conta | `IT/accounts-routes.int.test.ts:161-162`: `{ status: 409, body: { error: { code: 'email_taken' } } }`, `count(...)).toBe(1)`. `FE/app/cadastro/RegisterForm.test.tsx:161-163`: texto e `href`. `IT/accounts-adapters.int.test.ts:71` (cadastros simultâneos) | ✅ PASS |
| CONTA-04 | "A senha precisa ter pelo menos 8 caracteres." | `BA/domain/credentials.test.ts:44`; `IT/accounts-routes.int.test.ts:146-149` (`password: 'password_too_short'`); `FE/app/cadastro/RegisterForm.test.tsx:109` (`toHaveAccessibleDescription(...)`) | ✅ PASS |
| CONTA-05 | "A senha pode ter no máximo 72 caracteres." | `BA/domain/credentials.test.ts:50,54`; `IT/accounts-routes.int.test.ts:150`; `FE/app/cadastro/RegisterForm.test.tsx:120` | ✅ PASS |
| CONTA-06 | "Informe um e-mail válido." | `BA/domain/credentials.test.ts:32`; `IT/accounts-routes.int.test.ts:148` (`email: 'invalid_email'`); `FE/app/cadastro/RegisterForm.test.tsx:97` | ✅ PASS |
| CONTA-07 | "Informe seu nome." (vazio ou só espaços) | `BA/domain/credentials.test.ts:26-27`; `IT/accounts-routes.int.test.ts:143,148` (`name: '   '` → `required`); `FE/app/cadastro/RegisterForm.test.tsx:84` | ✅ PASS |
| CONTA-08 | Confirma e leva a `/entrar` com "E-mail confirmado. Agora é só entrar." | `IT/accounts-routes.int.test.ts:126`: `{ status: 200, body: { ok: true } }`. `FE/app/confirmar-email/page.test.tsx:46`: `redirect('/entrar?confirmado=1')`. `FE/app/entrar/page.test.tsx:40` | ✅ PASS |
| CONTA-09 | "Link de confirmação inválido ou já usado." + "Reenviar link de confirmação"; inválido, usado ou > 7 dias | `BA/application/confirm-email.test.ts:39,45,52,57`; `IT/accounts-routes.int.test.ts:197-200` (`400 invalid_link`); `FE/app/confirmar-email/page.test.tsx:26,28` | ✅ PASS |
| CONTA-10 | Ignora `role`, `confirmed`, `blocked`… | `IT/accounts-routes.int.test.ts:185-186`: `toMatchObject({ confirmed: false, blocked: false, username: email, provider: 'local' })`, `role.type).toBe('authenticated')`. `BA/application/register-account.test.ts:125` | ✅ PASS |
| CONTA-11 | Texto de consentimento com links `/termos-e-condicoes` e `/politica-de-privacidade` | `FE/app/cadastro/RegisterForm.test.tsx:57-67` (texto exato do `<p>` + `href`) | ✅ PASS |
| CONTA-12 | Abre a sessão e vai ao `voltar` ou, sem ele, a `/minha-conta` | `FE/app/entrar/page.test.tsx:54,62`: `replace('/minha-conta/pedidos/EMB-1')` / `replace('/minha-conta')`. `FE/app/api/conta/session-routes.test.ts:46-60` (cookie gravado, `{ ok: true }`). `IT/accounts-routes.int.test.ts:128-130` | ✅ PASS |
| CONTA-13 | "E-mail ou senha incorretos.", igual nos dois casos | `IT/accounts-routes.int.test.ts:213`: `expect(unknown).toEqual(wrong)`. `BA/application/log-in.test.ts:29,33`. `FE/app/entrar/LoginForm.test.tsx:54` | ✅ PASS |
| CONTA-14 | "Confirme seu e-mail para entrar." + botão de reenvio | `IT/accounts-routes.int.test.ts:123`: `{ status: 403, body: { error: { code: 'not_confirmed' } } }`. `FE/app/entrar/LoginForm.test.tsx:73-74` | ✅ PASS |
| CONTA-15 | Mensagem neutra e envio só para conta pendente | `IT/accounts-routes.int.test.ts:290-299` (2 e-mails para a pendente, 0 para e-mail sem conta, link antigo 400, novo 200); `FE/app/entrar/LoginForm.test.tsx:80` | ✅ PASS |
| CONTA-16 | "Muitas tentativas. Tente de novo em alguns minutos." (5 a cada 5 min por rota, pela chave da premissa emendada) | `IT/accounts-routes.int.test.ts:227,239,249,269,279` (`[… x5, 429]` por e-mail, token, código e conta); `BA/infrastructure/http/attempt-limit.test.ts:44` (`{ max: 5, windowMs: 5 * 60_000 }`); `FE/app/api/conta/forward.test.ts:137-138`; `FE/app/entrar/LoginForm.test.tsx:64` | ✅ PASS |
| CONTA-17 | `voltar` fora do site → `/minha-conta` | `FE/app/entrar/page.test.tsx:65-72` (`//golpe.com`, `https://golpe.com`, `carrinho`); `FE/services/account/return-path.test.ts:20` | ✅ PASS |
| CONTA-18 | Cookie `httpOnly`, `SameSite=Lax`, `Secure` em produção, 30 dias; JWT nunca na resposta | `FE/lib/session.test.ts:32-35,44`; `FE/app/api/conta/session-routes.test.ts:59-60`: `toEqual({ ok: true })`, `not.toContain('jwt-da-cliente')`; `FE/app/api/conta/account-routes.test.ts:195-196` | ✅ PASS |
| CONTA-19 | Apaga o cookie e leva à página inicial | `FE/app/api/conta/session-routes.test.ts:118-125` (cookie expirado, `303`, `location === STORE + '/'`); `FE/app/minha-conta/layout.test.tsx:31-34` | ✅ PASS |
| CONTA-20 | Link `/minha-conta` "Minha conta" com sessão; `/entrar` "Entrar" sem | `FE/components/Header/index.test.tsx:28-30,39-41` | ✅ PASS |
| CONTA-21 | Mensagem neutra exista ou não a conta | `FE/app/esqueci-senha/ForgotPasswordForm.test.tsx:38,47`; `IT/accounts-routes.int.test.ts:310-312` | ✅ PASS |
| CONTA-22 | Assunto "Criar nova senha — Embare Pearls", link `/redefinir-senha?code=` | `IT/accounts-routes.int.test.ts:313` + regex `:21`; `BA/application/request-password-reset.test.ts:29-32` (com `LINK_PATTERN` em `:8`) | ✅ PASS |
| CONTA-23 | Troca a senha e leva a `/entrar` com "Senha alterada. Entre com a nova senha." | `IT/accounts-routes.int.test.ts:322-332`; `FE/app/redefinir-senha/ResetPasswordForm.test.tsx:46`: `replace('/entrar?senha=1')`; `FE/app/entrar/page.test.tsx:41` | ✅ PASS |
| CONTA-24 | "Link inválido ou já usado. Peça um novo." + link `/esqueci-senha`; inválido, usado ou > 1 h | `BA/application/reset-password.test.ts:50,59,66,71`; `IT/accounts-routes.int.test.ts:326-329`; `FE/app/redefinir-senha/ResetPasswordForm.test.tsx:88-89` | ✅ PASS |
| CONTA-25 | "As senhas não são iguais." | `IT/accounts-routes.int.test.ts:318-321` (`passwordConfirmation: 'passwords_differ'`); `FE/app/redefinir-senha/ResetPasswordForm.test.tsx:55` | ✅ PASS |
| CONTA-26 | Sem sessão → `/entrar?voltar={caminho aberto}` | `FE/app/minha-conta/account-session.test.ts:38-43`; `FE/app/minha-conta/pages-guard.test.ts:13-20` (toda `page.tsx` chama `requireAccount(`); cada página passa o próprio caminho: `FE/app/minha-conta/page.test.tsx:46`, `FE/app/minha-conta/pedidos/[numero]/page.test.tsx:80`, além de `dados`, `senha` e `excluir`; `FE/app/api/conta/session-routes.test.ts:95-105` | ✅ PASS |
| CONTA-27 | Pedidos vinculados + convidada com o mesmo e-mail, 10/página, do mais recente ao mais antigo | `IT/accounts-me.int.test.ts:183-193` (ordem exata, `pageSize: 10`, `total: 11`, página 2) | ✅ PASS |
| CONTA-28 | Número, data dd/mm/aaaa, rótulo do admin, total em R$, link | `FE/app/minha-conta/page.test.tsx:61-64,69` | ✅ PASS |
| CONTA-29 | "Você ainda não tem pedidos." + "Ver produtos" → `/` | `FE/app/minha-conta/page.test.tsx:78-79`; `IT/accounts-me.int.test.ts:198-203` | ✅ PASS |
| CONTA-30 | Campos do detalhe | `FE/app/minha-conta/pedidos/[numero]/page.test.tsx:84-117` (itens, subtotal, cupom, Pix, frete, total, endereço, entrega com prazo, rastreio) | ✅ PASS |
| CONTA-31 | "Pedido não encontrado." com HTTP 404, igual nos dois casos | `IT/accounts-me.int.test.ts:234-235`: `{ status: 404, body: { error: { code: 'not_found' } } }`, `missing).toEqual(notOwn)`; `FE/app/minha-conta/pedidos/[numero]/page.test.tsx:136,144` (`notFound()` chamado; título "Pedido não encontrado.") | ✅ PASS |
| CONTA-32 | Só os campos necessários, sem os campos proibidos | `IT/accounts-me.int.test.ts:188,216-223` (chaves exatas; sem token, checkout, CPF, telefone); `BA/domain/customer-order-view.test.ts:89,101` | ✅ PASS |
| CONTA-33 | Sem token → 401/403 sem dados | `IT/accounts-me.int.test.ts:101-104` | ✅ PASS |
| CONTA-34 | Carrinho preenchido com os dados da conta; e-mail da conta sem edição | `FE/components/CheckoutFlow/account.test.tsx:99-108,117-120`; `FE/components/CartPage/index.test.tsx:97-99,104-105`; `IT/checkout-account.int.test.ts:63-67` (o backend grava o e-mail da conta mesmo com outro no corpo) | ✅ PASS |
| CONTA-35 | Backend vincula o pedido à conta | `IT/checkout-account.int.test.ts:75-83` (`order.cliente?.id === clienteId`, aparece em `/me/pedidos`); `FE/app/api/checkout/route.test.ts:83` (Bearer repassado) | ✅ PASS |
| CONTA-36 | Salva na conta nome, telefone, CPF e endereço do pedido | `FE/app/api/checkout/route.test.ts:100-124` (`PUT /clientes/me` com o corpo exato e o Bearer) | ✅ PASS |
| CONTA-37 | Sem sessão funciona como hoje + "Já tem conta? Entrar" → `/entrar?voltar=/carrinho` | `FE/components/CheckoutFlow/account.test.tsx:159-160`; `FE/components/CartPage/index.test.tsx:112,118-119`; `FE/app/api/checkout/route.test.ts:89` | ✅ PASS |
| CONTA-38 | Sessão vencida → pedido de convidada, sem erro | `IT/checkout-account.int.test.ts:89-94` (Bearer inválido: 200, `cliente` nulo, e-mail enviado) e `:98-107` (JWT de conta excluída) | ✅ PASS |
| CONTA-39 | Grava e mostra "Dados salvos." | `FE/app/minha-conta/dados/ProfileForm.test.tsx:70`; `IT/accounts-me.int.test.ts:121-134` | ✅ PASS |
| CONTA-40 | Mesmas regras e mensagens do carrinho | `FE/app/minha-conta/dados/ProfileForm.test.tsx:87-111,114-124` | ✅ PASS |
| CONTA-41 | "Este CPF já está em outra conta." | `IT/accounts-me.int.test.ts:153-160` (`409 cpf_taken`); `FE/app/minha-conta/dados/ProfileForm.test.tsx:133-134` | ✅ PASS |
| CONTA-42 | Endereço incompleto, CEP sem 8 dígitos ou UF inexistente → 400 sem gravar | `IT/accounts-me.int.test.ts:147-149` | ✅ PASS |
| CONTA-43 | E-mail sem edição em `/minha-conta/dados` | `FE/app/minha-conta/dados/page.test.tsx:54-55` (`getByText('ana@exemplo.com')`, `queryByDisplayValue(...)).not.toBeInTheDocument()`) | ✅ PASS |
| CONTA-44 | Troca, mantém a sessão, "Senha alterada." | `IT/accounts-routes.int.test.ts:364-368`; `FE/app/api/conta/account-routes.test.ts:195-196` (cookie com o JWT novo); `FE/app/minha-conta/senha/ChangePasswordForm.test.tsx:43` | ✅ PASS |
| CONTA-45 | "Senha atual incorreta." | `IT/accounts-routes.int.test.ts:349-352` (`401 wrong_password`); `FE/app/minha-conta/senha/ChangePasswordForm.test.tsx:55-56` | ✅ PASS |
| CONTA-46 | "A nova senha precisa ser diferente da atual." | `IT/accounts-routes.int.test.ts:353-356` (`400 same_password`); `FE/app/minha-conta/senha/ChangePasswordForm.test.tsx:68-69` | ✅ PASS |
| CONTA-47 | Apaga conta e dados, encerra a sessão, `/entrar` com "Sua conta foi excluída." | `IT/accounts-routes.int.test.ts:394-404`; `FE/app/api/conta/account-routes.test.ts:242-258` (cookie expirado); `FE/app/minha-conta/excluir/DeleteAccountForm.test.tsx:42`; `FE/app/entrar/page.test.tsx:42` | ✅ PASS |
| CONTA-48 | Pedidos mantidos sem vínculo | `IT/accounts-routes.int.test.ts:399-400` (`kept.cliente).toBeNull()`); `IT/accounts-adapters.int.test.ts:141` | ✅ PASS |
| CONTA-49 | "Senha incorreta." sem apagar nada | `IT/accounts-routes.int.test.ts:383-384`; `FE/app/minha-conta/excluir/DeleteAccountForm.test.tsx:53-54` | ✅ PASS |
| CONTA-50 | Antes do botão: irreversível e pedidos guardados por obrigação legal | `FE/app/minha-conta/excluir/page.test.tsx:29-33` (`compareDocumentPosition`) | ✅ PASS |
| CONTA-51 | Falha do Resend → mesma mensagem de sucesso + log "[email] conta {id}: falha ao enviar {confirmação\|nova senha} ({motivo})" | `IT/accounts-routes.int.test.ts:411-415`; `BA/application/register-account.test.ts:136`; `BA/application/request-password-reset.test.ts:85` | ✅ PASS |
| CONTA-52 | Sem `RESEND_API_KEY`/`EMAIL_FROM`: cria contas, não envia, aviso "[email] e-mails de conta desligados: falta {VAR}" **na inicialização** | `backend/src/index.test.ts:28-29,39-40` (o `bootstrap` emite o aviso exato); `BA/infrastructure/container.test.ts:20,24`; `BA/application/register-account.test.ts:154-160` (conta criada, sem envio, aviso sem dado pessoal) | ✅ PASS |
| CONTA-53 (emendado) | Papel Authenticated com as 4 rotas, cadastro próprio do Strapi desligado, confirmação ligada, `/api/auth/*` fechadas, sem passo manual | `IT/accounts-configure.int.test.ts:64-65` (estado logo depois do boot: `allow_register: false`, `email_confirmation: true`, nenhuma ação `auth.*` no Public); `:54` (`[403, 403, 403]` em `/auth/*`); `:60` (permissões exatas); `:77-83` (idempotente); `IT/accounts-me.int.test.ts:110` (permissão dada no bootstrap funciona) | ✅ PASS |
| CONTA-54 | Logs só com id e resultado | `IT/accounts-routes.int.test.ts:77-79,103` (`expectCleanLogs` depois de todo teste); `BA/application/delete-account.test.ts:37-38`; `FE/app/api/checkout/route.test.ts:127-136` | ✅ PASS |
| CONTA-55 | `aria-invalid` + `aria-describedby` e foco no 1º campo com erro | `FE/components/AccountForm/Field.test.tsx:24-26,57`; `FE/app/cadastro/RegisterForm.test.tsx:86,98,110` | ✅ PASS |
| CONTA-56 | Português, "Embare Pearls" no assunto e no rodapé, remetente `EMAIL_FROM`, HTML e texto | `BA/domain/account-emails.test.ts:11,15-18,22-23`; `IT/accounts-routes.int.test.ts:120` (`from: FROM`) | ✅ PASS |
| CONTA-57 | Log "[conta] conta {id} excluída" | `BA/application/delete-account.test.ts:31`; `IT/accounts-routes.int.test.ts:401` | ✅ PASS |

**Status**: ✅ 57/57 ACs com evidência que bate com a spec. Os 3 spec-precision gaps da rodada 1 foram resolvidos: "Próxima" corrigido; `error.tsx` com o texto de `unavailable`; chave do limitador definida na premissa emendada.

---

## Discrimination Sensor

Worktree isolada em `/tmp/claude-1000/s/752083685494/scratchpad/verifier-conta2` (HEAD `d091c41`), com `node_modules` da raiz, do `backend` e do `frontend` em link simbólico. Cada mutante foi aplicado num arquivo, os testes que o cobrem rodaram, e o arquivo foi restaurado com `git checkout`. Toda rodada de integração usou `flock` no lock compartilhado (`vitest.integration.config.ts` recompila o `dist` da worktree a cada rodada). No fim, a worktree foi removida com `git worktree remove --force`, e o `git status --porcelain` da árvore real ficou igual ao baseline capturado antes de tudo.

Linhas de base sem mutação na worktree: `attempt-limit.test.ts` + `index.test.ts` com 11/11; frontend `CartPage` + `minha-conta` com 49/49.

| # | File:line | Mutação | Testes que mataram | Killed? |
| - | --------- | ------- | ------------------ | ------- |
| F13 (rodada 1) | `FE/components/CartPage/index.tsx:64` | o pedido usa o e-mail digitado em vez do da conta | `FE/components/CartPage/index.test.tsx:91` | ✅ Killed (sobrevivia na rodada 1) |
| F18 (rodada 1) | `FE/components/CartPage/index.tsx:215` | o campo de e-mail editável aparece mesmo logada | `FE/components/CartPage/index.test.tsx:91` | ✅ Killed (sobrevivia na rodada 1) |
| L1 | `BA/infrastructure/http/attempt-limit.ts:40` | chave sem o valor (contador único por rota, o bug G1) | `attempt-limit.test.ts` (3 testes de `attemptKey`) | ✅ Killed |
| L2 | `BA/infrastructure/http/attempt-limit.ts:61` | off-by-one: `count >= max` → `count > max` (libera a 6ª tentativa) | `attempt-limit.test.ts:47,54` | ✅ Killed |
| L3 | `BA/infrastructure/http/attempt-limit.ts:33` | valor ausente vira um balde compartilhado (`'sem-valor'`) | `attempt-limit.test.ts:33` | ✅ Killed |
| L4 | `BA/infrastructure/http/attempt-limit.ts:34` | e-mail sem normalizar (maiúsculas ou espaços driblam o limite) | `attempt-limit.test.ts:9` | ✅ Killed |
| L5 | `BA/infrastructure/http/attempt-limit.ts:21` | janela de 1 min em vez de 5 | `attempt-limit.test.ts:43` | ✅ Killed |
| L6 | `backend/src/api/conta/middlewares/attempt-limit.ts:4` | exclusão contada por constante (`userId: 1`): todas as contas no mesmo balde | `IT/accounts-routes.int.test.ts:272` (conta A no limite não bloqueia B) | ✅ Killed (integração) |
| L7 | `backend/src/api/conta/middlewares/attempt-limit.ts:5` | o middleware nunca recusa | `IT/accounts-routes.int.test.ts` (5 testes de CONTA-16) | ✅ Killed (integração) |
| L8 | `backend/src/api/conta/routes/conta.ts:15` | `/conta/confirmar` lê `code` em vez de `confirmation` (fica sem limite) | `IT/accounts-routes.int.test.ts:244` | ✅ Killed (integração) |
| L9 | `backend/src/api/conta/routes/conta.ts:17` | `/conta/entrar` com assunto `user` (login sem limite) | `IT/accounts-routes.int.test.ts:218,230` | ✅ Killed (integração) |
| L10 | `BA/infrastructure/http/attempt-limit.ts:40` | chave sem a rota (login esgotado bloqueia esqueci a senha) | `attempt-limit.test.ts:27` e mais 3 | ✅ Killed |
| C1 | `backend/src/api/pedido/controllers/pedido.ts:56` | volta a `payload.customerEmail ?? user?.email` (estado da rodada 1) | `IT/checkout-account.int.test.ts:60` | ✅ Killed (integração) |
| C2 | `backend/src/api/pedido/controllers/pedido.ts:56` | usa só `payload.customerEmail` | `IT/checkout-account.int.test.ts:60` | ✅ Killed (integração) |
| C3 | `backend/src/api/pedido/controllers/pedido.ts:60` | `userId: null` (pedido da cliente logada sem vínculo) | `IT/checkout-account.int.test.ts:72` | ✅ Killed (integração) |
| C4 | `backend/src/utils/optional-user.ts:16-18` | `resolveOptionalUser` lança com token inválido | `IT/checkout-account.int.test.ts:88` | ✅ Killed (integração) |
| C5 | `backend/src/utils/optional-user.ts:15` | devolve `{ id }` do JWT sem conferir se a usuária existe | `IT/checkout-account.int.test.ts:60,97` | ✅ Killed (integração) |
| B1 | `backend/src/index.ts:268` | `bootstrap` sem o aviso "[email] e-mails de conta desligados: falta {VAR}" | `backend/src/index.test.ts:21,32` | ✅ Killed |
| B2 | `backend/src/index.ts:267` | `bootstrap` não chama `configureAccounts` | `IT/accounts-configure.int.test.ts:63` | ✅ Killed (integração) |
| B3 | `BA/infrastructure/strapi/configure-accounts.ts:23` | `allow_register: true` (cadastro próprio do Strapi ligado) | `IT/accounts-configure.int.test.ts:63,68` | ✅ Killed (integração) |
| E1 | `FE/app/minha-conta/error.tsx:9` | mostra `error.message` (vaza a mensagem crua) | `FE/app/minha-conta/error.test.tsx:9` | ✅ Killed |
| G1 | `FE/app/minha-conta/senha/page.tsx:8` | página sem `requireAccount` | `FE/app/minha-conta/pages-guard.test.ts:19` e `senha/page.test.tsx` | ✅ Killed |

**Sensor depth**: P0 ampliado (auth/segurança). São os 2 sobreviventes da rodada 1 e 20 mutantes novos sobre as correções da rodada 2: limitador, middleware, rotas, controller do checkout, usuária opcional, bootstrap, configuração, `error.tsx` e guarda.
**Result**: 22/22 mortos. Nenhum sobrevivente → PASS

---

## Gate Check

Rodados uma vez na árvore real, só leitura. As saídas ficam em `backend/dist`, `backend/build` e `frontend/.next`, que estão no `.gitignore`. O `global-setup` da integração restaura o `.strapi-updater.json`, e o porcelain ficou igual ao baseline.

| Gate | Comando | Exit | Resultado |
| ---- | ------- | ---- | --------- |
| Backend typecheck | `npm run typecheck` | 0 | ok |
| Backend unitários | `npx vitest run` | 0 | 47 arquivos, 674/674 aprovados |
| Backend integração | `flock <lock> npm run test:integration` | 0 | 24 arquivos, 291/291 aprovados |
| Backend build | `npm run build` | 0 | TS compilado, admin compilado |
| Frontend typecheck | `npm run typecheck` | 0 | ok |
| Frontend lint | `npm run lint` | 0 | 0 erros, 1 aviso já existente (`react-hooks/incompatible-library` em `AddressForm`) |
| Frontend testes | `npx vitest run` | 0 | 52 arquivos, 318/318 aprovados |
| Frontend build | `npm run build` | 0 | compilado |

- **Test count before feature** (`5f04de4`): backend unitários 515, frontend 75.
- **Rodada 1** (`e6279c2`): backend unitários 663, integração 281, frontend 309.
- **Rodada 2** (`d091c41`): backend unitários 674 (+11), integração 291 (+10), frontend 318 (+9).
- **Skipped tests**: nenhum. **Failures**: nenhuma.
- **Testes alterados que já existiam**:
  - `accounts-routes.int.test.ts` trocou `Stores.Memory.cleanAll()` (do `koa2-ratelimit`) por `accountAttempts.reset()`, porque o limitador mudou.
  - `minha-conta/page.test.tsx:98` passou a clicar em "Próxima".
  - Nenhuma asserção ficou mais fraca.

---

## Code Quality

| Principle | Status |
| --------- | ------ |
| Minimum code | ✅ (limitador de 71 linhas, sem dependência nova) |
| Surgical changes | ✅ (controller: 1 linha; Pagination: 1 linha) |
| No scope creep | ✅ |
| Matches patterns | ✅ (middleware de rota do Strapi; utilitário em `modules/accounts/infrastructure/http`) |
| Spec-anchored outcome check | ✅ |
| Per-layer Coverage Expectation | ✅ (`CartPage` com teste de componente; checkout do backend com Bearer válido, inválido e de conta excluída) |
| Every test maps to a spec requirement | ✅ |
| Documented guidelines followed: `.specs/STATE.md` AD-005, AD-006, AD-011 | ✅ |

---

## Edge Cases

- [x] CONTA-51 Resend fora do ar: sucesso + log com motivo
- [x] CONTA-52 envio desligado: aviso na inicialização provado no `bootstrap`
- [x] CONTA-53 bootstrap: cadastro do Strapi desligado, confirmação ligada, `/auth/*` fechadas, logo depois do boot
- [x] CONTA-54 logs sem dado pessoal
- [x] CONTA-55 `aria-*` e foco
- [x] CONTA-56 e-mails em pt-BR, HTML e texto
- [x] CONTA-57 log da exclusão
- [x] Limite de tentativas por e-mail, token, código ou conta; requisição sem valor não esgota o limite de ninguém
- [x] Sessão vencida no checkout (CONTA-38)

---

## Observações não bloqueantes

### N1 (Minor, disponibilidade): o `Map` do limitador passa de `MAX_TRACKED_KEYS`
- **Onde**: `backend/src/modules/accounts/infrastructure/http/attempt-limit.ts:55-58`. Quando `buckets.size >= 10_000`, `removeExpired` só apaga os baldes vencidos. Se todos estiverem dentro da janela, nada sai, o `set` acrescenta a chave nova e o `Map` cresce sem teto.
- **Efeito**:
  - Memória: o teto real é "requisições com valor novo em 5 minutos". Alguém que mande e-mails ou tokens aleatórios a `/api/conta/entrar` (pelo Next) cria uma entrada de cerca de 300 B por requisição. A 300 req/s isso dá uns 90 mil baldes (cerca de 30 MB), que saem depois de 5 minutos.
  - CPU: acima de 10 mil chaves, cada chave nova percorre o `Map` inteiro (O(n) por requisição), um custo quadrático enquanto durar a rajada.
  - Não há perda de correção: nenhum balde válido é apagado antes da hora, e o limite de 5 por chave continua valendo.
- **Por que não bloqueia**: a spec não define teto de memória nem comportamento sob inundação, e o limite de 5 a cada 5 minutos por chave segue correto. O mesmo tipo de inundação já custa uma consulta ao banco por requisição no login.
- **Sugestão**: depois de `removeExpired`, se ainda estiver em `>= MAX_TRACKED_KEYS`, apagar os mais antigos (a ordem de inserção do `Map` dá o mais antigo primeiro), ou fazer a varredura no máximo uma vez a cada X segundos. Teste unitário: com `now` fixo e `MAX_TRACKED_KEYS + 1` chaves, o tamanho não passa do teto. Para isso, exportar o tamanho ou injetar o teto em `createAttemptLimiter`.

### Outras
- O limitador fica na memória do processo. Com mais de uma instância do Strapi, cada uma conta à parte. Hoje é uma instância só.
- `POST /conta/trocar-senha` não tem limitador. A spec não o lista entre as rotas limitadas, e a rota exige sessão. Uma sessão roubada poderia tentar senhas atuais sem limite, mas ela já dá acesso à conta.
- As chaves por `confirmation`/`code` não freiam a adivinhação de tokens (cada palpite tem o próprio balde). A defesa contra isso é a entropia do token mais o hash no banco, e a spec escolheu essa chave de propósito.
- CONTA-38 foi testado com token inválido e com o JWT de uma conta excluída, não com um JWT bem assinado e vencido. O caminho é o mesmo: `jwt.getToken` lança e `resolveOptionalUser` devolve `null` (`backend/src/utils/optional-user.ts:16-18`).
- Continuam valendo as observações da rodada 1: `isSameOrigin` atrás de proxy, o GET de confirmação consumido por antivírus de e-mail e o `GET /api/conta/sair` sem conferir `Origin`.

---

## Requirement Traceability Update

| Requirement | Previous Status | New Status |
| ----------- | --------------- | ---------- |
| CONTA-01 a CONTA-33 | ✅ Verified (rodada 1) | ✅ Verified |
| CONTA-34 | ❌ Needs Fix (G2) | ✅ Verified |
| CONTA-35 | ⚠️ Needs test (G4) | ✅ Verified |
| CONTA-36, CONTA-37 | ✅ Verified | ✅ Verified |
| CONTA-38 | ❌ Needs Fix (G3) | ✅ Verified |
| CONTA-39 a CONTA-51 | ✅ Verified | ✅ Verified |
| CONTA-52, CONTA-53 | ⚠️ Needs Fix (G5) | ✅ Verified |
| CONTA-54 a CONTA-57 | ✅ Verified | ✅ Verified |

(O Verifier não edita `spec.md`; a atualização fica com o orquestrador.)

---

## Summary

**Overall**: ✅ Ready

**Spec-anchored check**: 57/57 ACs batem com a spec; 0 spec-precision gaps abertos
**Sensor**: 22/22 mutantes mortos (F13 e F18, sobreviventes da rodada 1, agora morrem)
**Gate**: backend 674 unitários + 291 integração, frontend 318; typecheck, lint e build ok

**What works**:
- O limitador conta por e-mail, token, código ou conta, e uma cliente não esgota o limite de outra.
- Na compra logada, o pedido sai com o e-mail da conta, tanto no carrinho quanto no backend, e fica vinculado à conta.
- Com sessão vencida ou conta excluída, o pedido sai como convidada.
- O aviso e a configuração da inicialização estão provados.
- `/minha-conta` tem guarda em toda página e tela de erro sem vazar a mensagem.

**Issues found**: nenhum bloqueante. N1 (teto do `Map` do limitador) fica como melhoria.

**Next steps**: o orquestrador atualiza a rastreabilidade em `spec.md` e, se quiser, abre uma tarefa para N1.

---

## validate_state.py

`python3 /home/beatriz/.claude/skills/tlc-spec-driven/scripts/validate_state.py conta-cliente --root /home/beatriz/beatriz/personal/embare-store`

```
validate_state: 0 error(s) across [conta-cliente]
```

Exit 0: o relatório existe, tem veredito PASS e traz evidência `file:line`.

## Lessons

PASS limpo: nenhum AC sem evidência, nenhum mutante sobrevivente, nenhum spec-precision gap aberto e nenhum `SPEC_DEVIATION` novo. Pela regra de `lessons.md`, nada novo foi gravado. As lições da rodada 1 (L-017 a L-021) continuam como candidatas; não há lição confirmada a reforçar ou penalizar.
