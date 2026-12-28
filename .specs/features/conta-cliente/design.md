# Conta da cliente — Design

**Spec**: `.specs/features/conta-cliente/spec.md`
**Status**: Approved

---

## Architecture Overview

Três camadas, cada uma com um papel só:

1. **Backend, módulo `accounts`** (`backend/src/modules/accounts`): as regras de cadastro, confirmação, login, senha, perfil, pedidos da cliente e exclusão. Ele usa o que o Strapi já resolve bem (hash de senha, emissão de JWT, limitador de tentativas, tabela de usuários), mas as rotas e as decisões são nossas (escolha da dona: "rotas próprias"). As rotas de autenticação do Strapi (`/api/auth/*`) ficam fechadas para o público.
2. **Backend, rotas HTTP**: `src/api/conta` (novo) e os controllers que já existem de `cliente` e `pedido` só traduzem HTTP em casos de uso (AD-002). Os erros saem como **códigos** (`email_taken`, `invalid_credentials`…), nunca como texto.
3. **Frontend, camada de servidor do Next**: route handlers em `src/app/api/conta/*` e `src/app/api/checkout` guardam o JWT num cookie `httpOnly` e chamam o Strapi com `Authorization: Bearer`. As páginas de `/minha-conta` são server components que leem o cookie. Os textos em português ficam no frontend, num mapa código → mensagem.

```mermaid
graph TD
  B[Navegador] -->|form| RH[Route handlers Next /api/conta/*]
  B -->|página| SC[Server components /minha-conta]
  RH -->|cookie httpOnly embare_sessao| B
  RH -->|Bearer JWT| API[Strapi /api/conta/*, /clientes/me, /me/pedidos]
  SC -->|Bearer JWT| API
  API --> CT[Controllers finos]
  CT --> UC[Casos de uso modules/accounts/application]
  UC --> D[Domínio: validação, tokens, e-mails]
  UC --> P[(Portas)]
  P --> UA[StrapiUserAccounts: users-permissions]
  P --> CP[StrapiCustomerProfiles: cliente]
  P --> CO[StrapiCustomerOrders: pedido]
  P --> RS[ResendEmailSender reaproveitado]
  P --> JW[StrapiSessionTokens: jwt do Strapi]
```

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --------- | -------- | ---------- |
| `ResendEmailSender`, `EmailMessage`, `EmailSendError` | `backend/src/modules/order-emails/{infrastructure/resend,application/ports}.ts` | Mesmo adaptador para os e-mails de conta |
| `renderEmail`, `escapeHtml`, `STORE_NAME` | `backend/src/modules/order-emails/domain/{order-email,email-format}.ts` | Montar HTML e texto dos e-mails de conta com o mesmo layout |
| `readEmailConfig` / `emailConfigWarnings` | `backend/src/modules/order-emails/infrastructure/container.ts` | Ler `RESEND_API_KEY` e `EMAIL_FROM`; avisos de conta seguem o mesmo formato |
| Serviço `user` do users-permissions | `@strapi/plugin-users-permissions/server/services/user.js` (`add`, `edit`, `validatePassword`, `fetchAuthenticatedUser`) | Criar usuária com senha em hash, trocar senha, conferir senha |
| Serviço `jwt` do users-permissions | `.../services/jwt.js` (`issue`) | Emitir o mesmo JWT que o Strapi valida em `ctx.state.user` |
| Middleware `plugin::users-permissions.rateLimit` | `.../middlewares/rateLimit.js` | Ligar nas rotas públicas de conta; a chave usa `body.email` |
| `resolveOptionalUser` | `backend/src/utils/optional-user.ts` | Checkout continua tratando token inválido como convidada (CONTA-38) |
| `CreateCheckout` com `userId` | `backend/src/modules/checkout/application/create-checkout.ts:31,104,122` | Já vincula o pedido à cliente (CONTA-35) |
| `formatAddressLines` | `backend/src/modules/orders/domain/shipping-address.ts:11` | Linhas do endereço no detalhe do pedido, sem CPF e telefone |
| Validação de CPF e máscaras | `frontend/src/hooks/useCpfValidation.ts`, `frontend/src/utils/checkoutMasks.ts` | Mesmas regras em `/minha-conta/dados` (CONTA-40) |
| `CustomerDataForm`, `AddressForm` | `frontend/src/components/` | Reaproveitados na página de dados |
| `STATUS_LABELS` do admin | `backend/src/admin/pages/orders/format.ts:11` | Copiados para o frontend com os mesmos textos (CONTA-28) |
| `Pagination` | `frontend/src/components/Pagination` | Paginação da lista de pedidos |

### Integration Points

| System | Integration Method |
| ------ | ------------------ |
| Tabela `up_users` | Usuária com `username = email`, `confirmed`, `blocked`; `confirmationToken` e `resetPasswordToken` guardam o hash do token |
| Tabela `clientes` | Um registro por usuária (`user` oneToOne); criado no cadastro com o nome |
| Tabela `pedidos` | Leitura por `cliente` ou por `customerEmail` sem cliente; a exclusão remove só o vínculo |
| Papéis do users-permissions | Configurados por código no bootstrap (CONTA-53) |
| Checkout do frontend | `createCheckoutSession` passa a chamar `POST /api/checkout` do Next, que repassa o token |

---

## Components

### Backend — domínio (`modules/accounts/domain`)

#### `credentials.ts`
- **Purpose**: Regras de nome, e-mail e senha.
- **Interfaces**:
  - `normalizeEmail(raw: unknown): string | null`: tira espaços, passa para minúsculas, valida formato; `null` se inválido.
  - `validateRegistration(input): FieldErrors<'name' | 'email' | 'password'>`: códigos `required`, `invalid_email`, `password_too_short` (< 8), `password_too_long` (> 72 caracteres ou > 72 bytes em UTF-8, o limite do bcrypt).
  - `validateNewPassword(password, confirmation): FieldErrors<'password' | 'passwordConfirmation'>`: inclui `passwords_differ`.

#### `link-token.ts`
- **Purpose**: Token dos links com validade, guardado em hash.
- **Interfaces**:
  - `createLinkToken(randomHex: string, issuedAt: Date): string`: formato `{issuedAtEpochSeconds}.{randomHex}`.
  - `parseLinkToken(token: string, now: Date, maxAgeSeconds: number): { ok: true } | { ok: false }`: recusa formato errado, data futura e token vencido.
  - `hashLinkToken(token: string, sha256: (s: string) => string): string`.
- **Nota**: como o hash cobre o token inteiro, alterar a data do token muda o hash e a busca não acha nada.

#### `profile.ts`
- **Purpose**: Validação dos dados salvos da cliente.
- **Interfaces**: `validateProfile(input): { ok: true; profile: CustomerProfile } | { ok: false; errors: FieldErrors }`. Nome obrigatório; telefone com 10 ou 11 dígitos; CPF com dígitos verificadores; endereço com CEP de 8 dígitos, rua, número, bairro, cidade e UF dentro das 27 siglas; complemento opcional.

#### `customer-order-view.ts`
- **Purpose**: Formato das respostas de pedidos da cliente (CONTA-32).
- **Interfaces**: tipos `CustomerOrderSummary` e `CustomerOrderDetail`; `toOrderDetail(record)` monta o detalhe só com os campos permitidos.

#### `account-emails.ts`
- **Purpose**: Assunto, HTML e texto dos e-mails de conta.
- **Interfaces**: `buildConfirmationEmail({ link })` com o assunto "Confirme seu e-mail — Embare Pearls"; `buildPasswordResetEmail({ link })` com o assunto "Criar nova senha — Embare Pearls". Ambos usam `renderEmail`.

### Backend — aplicação (`modules/accounts/application`)

#### Portas (`ports.ts`)
```ts
interface UserAccounts {
  findByEmail(email: string): Promise<AccountUser | null>;
  create(input: { email: string; password: string; confirmationTokenHash: string }): Promise<AccountUser>; // lança EmailTakenError
  findByConfirmationHash(hash: string): Promise<AccountUser | null>;
  findByResetHash(hash: string): Promise<AccountUser | null>;
  update(id: number, change: { confirmed?: true; confirmationTokenHash?: string | null; resetTokenHash?: string | null; password?: string }): Promise<void>;
  verifyPassword(id: number, password: string): Promise<boolean>;
  deleteWithProfile(id: number): Promise<void>; // transação: cliente + usuária
}
interface AccountUser { id: number; email: string; confirmed: boolean; blocked: boolean }
interface CustomerProfiles {
  createForUser(userId: number, fullName: string): Promise<void>;
  get(userId: number): Promise<StoredProfile>; // cria vazio se faltar
  save(userId: number, profile: CustomerProfile): Promise<void>; // lança CpfTakenError
}
interface CustomerOrders {
  list(owner: OrderOwner, page: number, pageSize: number): Promise<{ rows: CustomerOrderSummary[]; total: number }>;
  findByNumber(owner: OrderOwner, orderNumber: string): Promise<CustomerOrderDetail | null>;
}
interface OrderOwner { userId: number; email: string }
interface SessionTokens { issue(userId: number): string }
interface Secrets { randomHex(bytes: number): string; sha256(text: string): string }
interface Clock { now(): Date }
// EmailSender e Logger: as mesmas formas do módulo order-emails
```

#### Casos de uso
| Caso de uso | Entrada | Saída / erros | Requisitos |
| ----------- | ------- | ------------- | ---------- |
| `RegisterAccount` | name, email, password | `{ email }`; `ValidationFailed(fields)`, `EmailTaken`; o e-mail sai depois de criar a conta e uma falha só vira log | CONTA-01..07, 10, 51 |
| `ConfirmEmail` | token | ok; `InvalidLink` | CONTA-08, 09 |
| `ResendConfirmation` | email | sempre ok; envia só para conta não confirmada e não bloqueada | CONTA-15 |
| `LogIn` | email, password | `{ jwt }`; `InvalidCredentials` (inclui bloqueada), `NotConfirmed` | CONTA-12..14 |
| `RequestPasswordReset` | email | sempre ok; envia só se a conta existe e não está bloqueada | CONTA-21, 22 |
| `ResetPassword` | code, password, confirmation | ok; `ValidationFailed`, `InvalidLink` | CONTA-23..25 |
| `ChangePassword` | userId, current, password, confirmation | `{ jwt }`; `WrongPassword`, `SamePassword`, `ValidationFailed` | CONTA-44..46 |
| `DeleteAccount` | userId, password | ok; `WrongPassword`; log "[conta] conta {id} excluída" | CONTA-47..49, 57 |
| `GetProfile` / `UpdateProfile` | userId (+ dados) | perfil + e-mail; `ValidationFailed`, `CpfTaken` | CONTA-34, 39..43 |
| `ListMyOrders` / `GetMyOrder` | owner, page / orderNumber | lista paginada / detalhe; `NotFound` | CONTA-27..32 |

Tokens: `ConfirmEmail` aceita até 7 dias e `ResetPassword` até 1 hora. Ao usar, o hash é apagado (uso único). Um reenvio troca o hash, e o link anterior deixa de valer.

### Backend — infraestrutura

#### `infrastructure/strapi/user-accounts.ts` (`StrapiUserAccounts`)
- Usa `strapi.plugin('users-permissions').service('user')` para `add` (com hash da senha, `provider: 'local'`, papel `authenticated`, `username = email`, `confirmed: false`), `edit` e `validatePassword`.
- As buscas são por `db.query('plugin::users-permissions.user')`.
- `deleteWithProfile` roda dentro de `strapi.db.transaction`: apaga o cliente e depois a usuária. Os vínculos de pedidos com o cliente somem junto, e os pedidos ficam.
- `create` lança `EmailTakenError` quando já existe usuária com o e-mail (contando username, como o Strapi). A checagem é dentro da transação, com a restrição de unicidade de e-mail do Strapi como rede final.

#### `infrastructure/strapi/customer-profiles.ts`
- Lê e grava em `api::cliente.cliente` pela relação `user`.
- O endereço vai em `defaultShippingAddress` no formato `{ zipcode, street, number, complement, neighborhood, city, state }`.
- Substitui as duas cópias de `getOrCreateClienteByUserId` dos controllers.
- Traduz o erro de CPF duplicado do lifecycle em `CpfTakenError`.

#### `infrastructure/strapi/customer-orders.ts`
- Filtro: `$or: [{ cliente: { id: userId } }, { cliente: { id: { $null: true } }, customerEmail: { $eqi: email } }]`.
- `select` explícito e `populate: { items }`, ordenado por `createdAt desc`.
- Só os campos de `customer-order-view`.

#### `infrastructure/strapi/session-tokens.ts`, `node-secrets.ts`
- `jwt.issue({ id })` do users-permissions; `crypto.randomBytes` e `createHash('sha256')`.

#### `infrastructure/container.ts`
- `buildAccountsModule(strapi, env)` monta os casos de uso.
- O envio de e-mail é um `EmailSender` desligado (só registra o aviso por envio) quando `readEmailConfig` devolve nulo.
- `accountEmailWarnings(env)` devolve `[email] e-mails de conta desligados: falta {VAR}`.

#### `infrastructure/strapi/configure-accounts.ts` (bootstrap, CONTA-53)
Roda no bootstrap e é idempotente:
- **Configurações avançadas do users-permissions**: `allow_register: false` (desliga o cadastro do Strapi), `email_confirmation: true` (defesa extra se `/api/auth/local` for reaberto), `unique_email: true`.
- **Papel Public**: remove todas as permissões `plugin::users-permissions.auth.*`.
- **Papel Authenticated**:
  - garante `api::cliente.cliente.me`, `api::cliente.cliente.updateMe`, `api::pedido.pedido.me`, `api::pedido.pedido.meOne`, `api::conta.conta.changePassword` e `api::conta.conta.deleteAccount`;
  - remove `plugin::users-permissions.auth.changePassword`.

#### Rotas HTTP
`backend/src/api/conta/routes/conta.ts` e `controllers/conta.ts`:

| Método e caminho | Auth | Limite | Caso de uso |
| ---------------- | ---- | ------ | ----------- |
| POST `/conta/cadastro` | pública | sim | RegisterAccount |
| POST `/conta/confirmar` | pública | sim | ConfirmEmail |
| POST `/conta/reenviar-confirmacao` | pública | sim | ResendConfirmation |
| POST `/conta/entrar` | pública | sim | LogIn |
| POST `/conta/esqueci-senha` | pública | sim | RequestPasswordReset |
| POST `/conta/nova-senha` | pública | sim | ResetPassword |
| POST `/conta/trocar-senha` | Authenticated | não | ChangePassword |
| POST `/conta/excluir` | Authenticated | sim | DeleteAccount |

Rotas que já existem e passam a delegar ao módulo:
- `GET` e `PUT /clientes/me` → GetProfile / UpdateProfile;
- `GET /me/pedidos?page=` → ListMyOrders;
- `GET /me/pedidos/:orderNumber` → GetMyOrder (o parâmetro passa a ser o número do pedido).

Os controllers leem só os campos esperados do corpo (CONTA-10) e respondem:
- `400 { error: { code: 'validation', fields } }`;
- `401 invalid_credentials` / `wrong_password`;
- `403 not_confirmed`;
- `409 email_taken` / `cpf_taken`;
- `400 invalid_link` / `same_password`;
- `404 not_found`;
- `429` do limitador.

### Frontend

#### `src/lib/session.ts` (server-only)
- Cookie `embare_sessao`: `httpOnly`, `sameSite: 'lax'`, `secure` em produção, `path: '/'`, `maxAge` de 30 dias.
- `getSessionToken()`, `setSessionToken(jwt)`, `clearSession()` via `cookies()` do Next.

#### `src/lib/strapi-server.ts` (server-only)
- `strapiServerFetch(path, { method, body, token })`: base `NEXT_PUBLIC_STRAPI_URL`, `cache: 'no-store'`, repassa o status e o JSON.

#### Route handlers (`src/app/api/conta/*/route.ts`, `src/app/api/checkout/route.ts`)
- **`entrar`**: chama `/conta/entrar`; com sucesso grava o cookie e devolve `{ ok: true }` sem o JWT (CONTA-18).
- **`sair`**: apaga o cookie e redireciona (GET com `?voltar=`, usado quando a sessão vence; POST pelo botão "Sair").
- **`cadastro`, `confirmar`, `reenviar-confirmacao`, `esqueci-senha`, `nova-senha`**: repassam ao Strapi e devolvem `{ ok }` ou `{ error: code, fields }`.
- **`trocar-senha`**: repassa com o token; com sucesso grava o JWT novo.
- **`excluir`**: repassa; com sucesso apaga o cookie.
- **`perfil`** (GET/PUT): repassa a `/clientes/me`; 401 sem sessão.
- **`sessao`** (GET): `{ logado: boolean }` pela presença do cookie, usado pelo cabeçalho.
- **`checkout`** (POST): repassa a `/pedidos/checkout-session` com Bearer quando há cookie. Se a resposta for de sucesso e houver sessão, grava o perfil com `PUT /clientes/me` usando nome, telefone, CPF e endereço do pedido (CONTA-36). Uma falha ao gravar o perfil não muda a resposta.
- Todo POST confere o cabeçalho `Origin` contra o host da própria loja e responde 403 se for diferente (defesa contra CSRF somada ao `SameSite=Lax`).

#### Mensagens (`src/services/account/messages.ts`)
- Mapa código → texto da spec, por exemplo `email_taken` → "Já existe uma conta com este e-mail.", `password_too_short` → "A senha precisa ter pelo menos 8 caracteres.", `rate_limited` → "Muitas tentativas. Tente de novo em alguns minutos."

#### Páginas
| Rota | Tipo | Notas |
| ---- | ---- | ----- |
| `/cadastro` | server + form client | CONTA-01..07, 11; estado de sucesso com o e-mail |
| `/entrar` | server + form client | `voltar` validado por `safeReturnPath` (CONTA-17); mensagens por `?confirmado=1`, `?senha=1`, `?excluida=1` |
| `/confirmar-email` | server | chama `/api/conta/confirmar` no servidor; sucesso → redirect `/entrar?confirmado=1`; erro → mensagem e botão de reenviar |
| `/esqueci-senha`, `/redefinir-senha` | server + form client | CONTA-21..25 |
| `/minha-conta/layout.tsx` | server | busca o perfil com o token; sem token ou com 401 → `/api/conta/sair?voltar=...`, que apaga o cookie e leva a `/entrar?voltar=` (CONTA-26); menu: Pedidos, Meus dados, Senha, Excluir conta, Sair |
| `/minha-conta` | server | lista paginada `?pagina=` (CONTA-27..29) |
| `/minha-conta/pedidos/[numero]` | server | detalhe; `notFound()` com "Pedido não encontrado." (CONTA-30, 31) |
| `/minha-conta/dados` | server + form client | reaproveita `CustomerDataForm` e `AddressForm`; e-mail só leitura (CONTA-39..43) |
| `/minha-conta/senha` | server + form client | CONTA-44..46 |
| `/minha-conta/excluir` | server + form client | aviso e senha (CONTA-47..50) |

#### Componentes compartilhados
- `src/components/AccountForm/Field.tsx`: rótulo, `aria-invalid`, `aria-describedby` e a mensagem do campo.
- `useFocusFirstError`: move o foco para o primeiro campo com erro depois do envio (CONTA-55).
- `Header`: busca `/api/conta/sessao` ao montar e troca o ícone de pessoa por link para `/minha-conta` ou `/entrar` (CONTA-20).
- `CheckoutFlow`: ao montar busca `/api/conta/perfil`.
  - Com 200, preenche o formulário, trava o e-mail e esconde "Já tem conta? Entrar".
  - Sem sessão, mostra o link para `/entrar?voltar=/carrinho`.
  - `createCheckoutSession` passa a chamar `/api/checkout`.
  - Sai a chamada quebrada `updateCurrentCustomerProfile` do `CustomerDataForm`.

---

## Data Models

```ts
// Strapi users-permissions (existente)
interface UpUser { id: number; email: string; username: string; password: string; provider: 'local';
  confirmed: boolean; blocked: boolean; confirmationToken: string | null; resetPasswordToken: string | null }

// cliente (existente); o endereço passa a ter formato fixo
interface CustomerProfile {
  fullName: string; phone: string; cpf: string;
  shippingAddress: { zipcode: string; street: string; number: string; complement: string;
    neighborhood: string; city: string; state: string } | null;
}

interface CustomerOrderSummary { orderNumber: string; createdAt: string; status: OrderStatus; total: number }
interface CustomerOrderDetail extends CustomerOrderSummary {
  paymentMethod: 'pix' | 'card' | null;
  items: Array<{ productName: string; variantDescription: string | null; quantity: number; lineTotal: number }>;
  subtotal: number; couponCode: string | null; couponDiscount: number; pixDiscount: number; shippingTotal: number;
  addressLines: string[]; shippingService: string | null; shippingCarrier: string | null; shippingDeadline: number | null;
  trackingCode: string | null;
}
```

Nenhuma migração de esquema. `confirmationToken` e `resetPasswordToken` passam a guardar o hash, e a exclusão apaga a usuária e o cliente.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| -------------- | -------- | ----------- |
| Resend fora do ar no cadastro ou no esqueci a senha | Conta e token gravados; o envio falha e vira log `[email] conta {id}: falha ao enviar …` | Vê a mensagem de sucesso; pode reenviar o link |
| Resend sem configuração | `EmailSender` desligado; aviso na inicialização | Conta criada; em desenvolvimento, confirmação pelo admin |
| Excesso de tentativas | 429 do limitador do Strapi | "Muitas tentativas. Tente de novo em alguns minutos." |
| JWT vencido ou de conta excluída | Strapi responde 401; o layout de `/minha-conta` apaga o cookie e leva ao login | Volta para `/entrar` com `voltar` |
| JWT vencido no checkout | `resolveOptionalUser` devolve nulo; pedido de convidada | Compra concluída; o pedido aparece pela regra do e-mail |
| Gravação do perfil depois do checkout falha | Ignorada no route handler; log no servidor do Next | Nenhum |
| Strapi fora do ar | Route handler responde 503 `{ error: 'unavailable' }` | "Não foi possível falar com a loja agora. Tente de novo." |
| Corrida: dois cadastros com o mesmo e-mail | Restrição de unicidade do Strapi; o segundo vira `email_taken` | Mensagem de e-mail já cadastrado |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| ------- | -------------------- | ------ | ---------- |
| Rotas `/api/auth/*` do Strapi abertas ao público (register, forgotPassword, resetPassword, emailConfirmation, callback) | banco de dev: permissões do papel Public | Cadastro e login fora das nossas regras; e-mail pelo `sendmail` | `configureAccounts` remove as permissões e desliga `allow_register` no bootstrap; teste de integração tenta `POST /api/auth/local/register` e espera 403 |
| Papel Authenticated sem permissão nas rotas de conta | banco de dev; `order-repository.int.test.ts:226` insere à mão | `/clientes/me` e `/me/pedidos` quebrados em servidor novo | `configureAccounts` concede no bootstrap; teste de integração sem inserção manual |
| `meOne` devolve a linha crua do pedido | `backend/src/api/pedido/controllers/pedido.ts:185-214` | Vaza `publicToken` e dados internos | Controller passa a usar `GetMyOrder` com `select` explícito; teste confere as chaves exatas da resposta |
| `PUT /clientes/me` grava endereço e data de nascimento sem validação | `backend/src/api/cliente/controllers/cliente.ts:50` | JSON arbitrário salvo na conta | `UpdateProfile` valida e grava só nome, telefone, CPF e endereço |
| Três cópias de `getOrCreateClienteByUserId` | `cliente.ts:7`, `pedido.ts:35`, `order-repository.ts:42` | Comportamento divergente | As duas dos controllers saem; a do checkout fica (fora do escopo, item de limpeza do checklist) |
| Tokens de link sem validade e em texto puro no Strapi | users-permissions `auth.js:497,666` | Link antigo vale para sempre; vazamento do banco entrega links | Token com data e hash SHA-256 (`link-token.ts`) |
| Senha acima de 72 bytes é cortada pelo bcrypt | users-permissions `user.js:43` | Duas senhas diferentes passariam a valer igual | Validação recusa mais de 72 bytes em UTF-8 |
| Limitador em memória e IP errado atrás de proxy | `rateLimit.js:26-36` | Limite por IP vira global atrás de proxy; zera ao reiniciar | Proxy é item de infraestrutura do checklist; uma instância só no lançamento |
| JWT sem revogação | `jwtManagement: 'legacy-support'` | Sair ou trocar a senha não derruba outros aparelhos | Registrado como suposição da spec; conta excluída perde acesso porque o Strapi não acha a usuária |
| Cabeçalho é client component | `frontend/src/components/Header/index.tsx:1` | Ler o cookie no layout raiz tornaria todas as páginas dinâmicas | `/api/conta/sessao` consultado pelo cabeçalho; as páginas continuam com cache |
| Cross-módulo: `accounts` importa de `order-emails` | — | Acoplamento entre módulos | Importa só domínio puro (`renderEmail`) e o adaptador; mover para `modules/shared` fica para quando um terceiro módulo precisar |

---

## Tech Decisions

| Decision | Choice | Rationale |
| -------- | ------ | --------- |
| Erros da API | Códigos estáveis; texto só no frontend | Testes conferem códigos; trocar texto não mexe no backend |
| `username` da usuária | Igual ao e-mail | O Strapi exige username; o nome real fica no cliente |
| Onde gravar o perfil depois da compra | No route handler `/api/checkout` do Next, depois da resposta de sucesso | O token só existe no servidor do Next; o checkout do backend continua sem conhecer o perfil |
| Validação da sessão em `/minha-conta` | O layout busca o perfil a cada carregamento | Confere o token no Strapi e já traz o e-mail para as páginas |
| Detalhe pelo número do pedido | `/me/pedidos/:orderNumber` | Mesmo identificador da URL do site e do e-mail |

> Decisão de projeto nova: AD-011 (autenticação própria com cookie httpOnly no servidor do Next), registrada em `.specs/STATE.md`.
