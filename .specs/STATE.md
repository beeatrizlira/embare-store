# STATE

## Decisions

### AD-001
- **Decision**: O Strapi continua como CMS e backend da loja; não vamos construir um backoffice próprio.
- **Reason**: O admin do Strapi já cobre catálogo, pedidos e conteúdo; um backoffice próprio atrasaria o lançamento sem ganho para uma loja pequena.
- **Trade-off**: Ficamos presos às convenções e atualizações do Strapi 5.
- **Scope**: Todo o backend.
- **Date**: 2026-12-16
- **Status**: active

### AD-002
- **Decision**: Fluxos de negócio ficam em `backend/src/modules/<contexto>/{domain,application,infrastructure}`; controllers do Strapi só traduzem HTTP para casos de uso; o domínio não importa Strapi, Stripe, `process.env` nem relógio.
- **Reason**: Regras de pagamento testáveis sem banco e sem serviços externos (TDD), e Stripe/Melhor Envio substituíveis por adaptador.
- **Trade-off**: Mais arquivos e uma camada de composição; código legado migra só quando for tocado.
- **Scope**: Backend; primeiro módulo `checkout`, depois e-mails, contas e admin.
- **Date**: 2026-12-16
- **Status**: active

### AD-003
- **Decision**: Valores monetários no domínio são centavos inteiros (`Money`); decimal em reais só na persistência e na resposta HTTP.
- **Reason**: Evita erro de ponto flutuante em descontos e rateios.
- **Trade-off**: Conversão obrigatória na borda.
- **Scope**: Módulos em `backend/src/modules/`.
- **Date**: 2026-12-16
- **Status**: active

### AD-004
- **Decision**: Mudanças de status de pagamento são `UPDATE` condicionais cuja guarda vem de uma tabela de transições do domínio; operações que juntam pedido, estoque e cupom usam a porta `TransactionRunner` com um `Tx` opaco.
- **Reason**: Webhooks repetidos ou fora de ordem não podem aplicar estoque ou cupom duas vezes; a regra fica no domínio e a atomicidade no banco.
- **Trade-off**: Os adaptadores precisam aceitar e repassar `Tx`.
- **Scope**: Pagamentos e qualquer fluxo futuro com estoque ou cupom.
- **Date**: 2026-12-16
- **Status**: active

### AD-005
- **Decision**: Testes com Vitest; domínio e casos de uso com unitários e fakes em memória; adaptadores e rotas com integração em Postgres real (Docker) subindo o Strapi; sem SQLite.
- **Reason**: Produção usa Postgres; os bugs críticos encontrados eram de concorrência e SQL, que SQLite não reproduz.
- **Trade-off**: Testes de integração exigem Docker e levam dezenas de segundos.
- **Scope**: Backend e frontend (frontend com Vitest + Testing Library).
- **Date**: 2026-12-16
- **Status**: active

### AD-006
- **Decision**: Código em `backend/src/modules/` é checado com TypeScript estrito (`tsconfig.modules.json`); o resto do backend segue com a configuração atual.
- **Reason**: Ligar `strict` no backend inteiro geraria centenas de erros fora do escopo.
- **Trade-off**: Dois níveis de rigor convivem até o legado migrar.
- **Scope**: Backend.
- **Date**: 2026-12-16
- **Status**: active

### AD-007
- **Decision**: Webhook de pagamento é só um aviso: depois de autenticar a origem, o backend consulta o processador e decide o estado do pedido pelo que ele devolve, nunca pelo corpo do webhook.
- **Reason**: O Asaas não assina o webhook (só token fixo) e não tem consulta de checkout; reconsultar as cobranças torna o fluxo seguro contra evento forjado e idempotente contra evento repetido, fora de ordem ou perdido.
- **Trade-off**: Uma chamada à API do processador por webhook; se ela falhar, o webhook responde 500 e depende do reenvio do processador.
- **Scope**: Pagamentos (`modules/checkout`) e qualquer integração futura com webhook.
- **Date**: 2026-12-22
- **Status**: active

### AD-008
- **Decision**: Toda compra de etiqueta (automática após o pagamento e manual pelo admin) passa por um único caso de uso, que pega uma trava expirável no pedido (`melhor_envio_lock_at`, 5 min) por update condicional e consulta o estado do envio no Melhor Envio antes de comprar, retomando da etapa em que parou.
- **Reason**: A etiqueta custa dinheiro; dois fluxos ou duas abas não podem comprá-la duas vezes, e o banco local pode estar atrás do Melhor Envio depois de uma falha no meio.
- **Trade-off**: Uma chamada extra ao Melhor Envio por geração; uma trava órfã segura novas tentativas por até 5 minutos.
- **Scope**: `modules/orders` e qualquer passo que gaste dinheiro em sistema externo.
- **Date**: 2026-12-28
- **Status**: active

### AD-009
- **Decision**: Rotas do admin próprio são registradas em `src/index.ts` com `strapi.server.routes({ type: 'admin', prefix: '/pedidos-admin' })` e protegidas pelas permissões do Content Manager sobre Pedido (`plugin::content-manager.explorer.read` para ler, `.update` para agir).
- **Reason**: O Strapi força rotas de `src/api` para a API pública; as permissões do Content Manager já são as que a dona administra no painel.
- **Trade-off**: As rotas ficam fora do lugar habitual do Strapi; quem der permissão de leitura em Pedido no Content Manager também libera a página.
- **Scope**: Backend, admin.
- **Date**: 2026-12-28
- **Status**: active

### AD-010
- **Decision**: Efeitos externos de um pagamento confirmado (etiqueta, e-mails) rodam depois da transação gravada, em segundo plano, disparados por uma porta do checkout; uma falha neles só vira log e nunca muda o resultado do pagamento, do estoque ou da revisão.
- **Reason**: O pagamento é a parte crítica; serviços externos lentos ou fora do ar não podem travar nem desfazer a confirmação.
- **Trade-off**: Sem fila persistente, um efeito pode se perder se o Strapi reiniciar no meio; a página "Pedidos" do admin é a rede de segurança.
- **Scope**: Backend, módulos `checkout`, `orders` e `order-emails`.
- **Date**: 2026-12-28
- **Status**: active

### AD-011
- **Decision**: Contas de cliente usam rotas próprias no módulo `accounts` (cadastro, confirmação, login, senha, exclusão) sobre os serviços do users-permissions (hash de senha, JWT, limitador); as rotas `/api/auth/*` do Strapi ficam fechadas ao público e as permissões são definidas por código no bootstrap. No site, o JWT fica só num cookie `httpOnly` gravado pelos route handlers do Next, que chamam o Strapi com `Authorization: Bearer`; a API devolve códigos de erro e o frontend escolhe o texto.
- **Reason**: As rotas do Strapi não aceitam o nome no cadastro, tratam falha de e-mail como erro, não expiram links, guardam tokens em texto puro e respondem em inglês; o token em `localStorage` ficaria exposto a script injetado.
- **Trade-off**: Mais código de autenticação nosso para manter; toda chamada autenticada do site passa pelo servidor do Next.
- **Scope**: Backend (`modules/accounts`, `src/api/conta`, bootstrap) e frontend (`src/app/api/*`, `/minha-conta`).
- **Date**: 2026-12-28
- **Status**: active

## Handoff

- **Feature**: `.specs/features/conta-cliente`
- **Phase / Task**: Execute concluído (T1–T45); Verifier PASS na rodada 2 (rodada 1 FAIL: limitador virava contador único da loja, `CartPage` sem teste, CONTA-38 sem teste e lacunas menores, corrigidos em `594e5d3`..`572fb3f`)
- **Completed**: módulo `accounts` no backend, rotas `/api/conta`, configuração do users-permissions no bootstrap, `/clientes/me` e `/me/pedidos` pelo módulo (sem `publicToken`), BFF no Next com cookie httpOnly, páginas públicas da conta, Minha conta e checkout logado pelo `/api/checkout`; limitador de tentativas próprio com teto de memória (`5929176`)
- **In-progress** (file:line): none
- **Next step**: decidir merge/push de `feat/conta-cliente`; em produção, confirmar que `request.url` do Next traz o domínio público (o `Origin` é conferido contra ele)
- **Observações não bloqueantes do Verifier**: limitador conta por processo (várias instâncias do Strapi contam à parte); `/conta/trocar-senha` sem limite (exige sessão); CONTA-38 testado com token inválido e conta excluída, não com JWT vencido; antivírus de e-mail pode consumir o link de confirmação antes da cliente; `GET /api/conta/sair` sem conferência de `Origin`
- **Blockers**: nenhum no código; e-mails de conta só saem com `RESEND_API_KEY` e `EMAIL_FROM` preenchidos
- **Pendências fora da feature**: `includeUnparsed` em `backend/config/middlewares.ts` não é mais necessário; `stripe` ainda listado no `package-lock.json` da raiz; carrinhos já salvos no navegador mantêm o preço antigo; links do menu e rodapé apontam para `/coleções` (com acento); dados de remetente de teste em `backend/.env`
- **Uncommitted files**: `CHECKLIST-LANCAMENTO.md`, `backend/docker-compose.yml`, `.claude/`, `backend/.strapi-updater.json`, `backend/public/uploads/*`
- **Branch**: `feat/conta-cliente` (local, não enviado), criado da main em `4f72898`
