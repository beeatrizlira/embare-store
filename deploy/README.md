# Deploy na VPS (Hostinger + Coolify)

Este guia coloca a loja no ar numa VPS da Hostinger com o Coolify. O Coolify baixa o repositório do GitHub, monta as imagens com o `docker-compose.prod.yml` da raiz e publica tudo atrás do Traefik, com HTTPS automático.

O que sobe:

| Serviço    | O que é                                   | Endereço público          |
| ---------- | ----------------------------------------- | ------------------------- |
| `web`      | Loja (Next.js)                            | `https://loja.com.br`     |
| `strapi`   | API e painel (Strapi)                     | `https://api.loja.com.br` |
| `postgres` | Banco de dados (Postgres 16)              | nenhum (só rede interna)  |
| `backup`   | Backup diário do banco para o R2          | nenhum                    |

As imagens dos produtos ficam no Cloudflare R2, não na VPS. Assim um redeploy não apaga nada.

Troque `loja.com.br` pelo domínio real em todo o guia.

## 1. Pré-requisitos

- **VPS Hostinger KVM 2** (2 vCPU, 8 GB de RAM) com o template **Coolify** (Ubuntu). O build do painel do Strapi roda na própria VPS e precisa dessa memória.
- **Domínio no Registro.br.**
- **Conta na Cloudflare** com o R2 ativado.
- **Repositório no GitHub** com acesso pelo Coolify (GitHub App do Coolify).
- Contas já usadas pela loja: Asaas, Melhor Envio e Resend.

### 1.1 DNS

Crie dois registros `A` apontando para o IP da VPS:

| Nome             | Tipo | Valor       |
| ---------------- | ---- | ----------- |
| `loja.com.br`    | A    | IP da VPS   |
| `api.loja.com.br`| A    | IP da VPS   |

Se quiser `www`, crie também `www.loja.com.br` → IP da VPS.

Os registros da loja e da API precisam ficar **sem o proxy da Cloudflare** (nuvem cinza, "DNS only"). O limite de tentativas do checkout usa o IP real da cliente, e o Traefik só vê esse IP se a conexão chegar direto nele.

### 1.2 Cloudflare R2

São dois buckets:

1. **Imagens** (ex.: `embare-imagens`), com acesso público.
2. **Backups** (ex.: `embare-backups`), **privado**. Nunca ative acesso público nele: o backup tem os dados das clientes.

Passo a passo:

1. No painel da Cloudflare, abra **R2 → Create bucket** e crie os dois buckets.
2. No bucket de imagens, abra **Settings → Public access** e escolha uma opção:
   - **Domínio próprio** (recomendado), ex.: `imagens.loja.com.br`. Exige que o DNS do domínio esteja na Cloudflare. Dá para manter o registro no Registro.br e trocar só os servidores DNS para os da Cloudflare. Nesse caso, deixe `loja.com.br` e `api.loja.com.br` como "DNS only".
   - **Subdomínio r2.dev**. Funciona sem mexer no DNS, mas a Cloudflare limita o tráfego e não recomenda para produção.
3. Anote a URL pública do bucket de imagens, sem barra no fim. Ela vira `R2_PUBLIC_URL` e `NEXT_PUBLIC_MEDIA_URL`.
4. Em **R2 → Manage API tokens → Create API token**, crie um token com permissão **Object Read & Write**, limitado aos dois buckets. Anote o **Access Key ID** e o **Secret Access Key**.
5. Anote o **Account ID** (aparece na página do R2).

As imagens ficam em `uploads/` no bucket de imagens. Os backups ficam em `backups/` no bucket de backups.

## 2. Gerar os segredos

Gere cada segredo com:

```sh
openssl rand -base64 32
```

| Variável                  | Como gerar                                                    |
| ------------------------- | ------------------------------------------------------------- |
| `APP_KEYS`                | 4 valores separados por vírgula: `a,b,c,d`                    |
| `API_TOKEN_SALT`          | 1 valor                                                       |
| `ADMIN_JWT_SECRET`        | 1 valor                                                       |
| `TRANSFER_TOKEN_SALT`     | 1 valor                                                       |
| `JWT_SECRET`              | 1 valor                                                       |
| `ENCRYPTION_KEY`          | 1 valor                                                       |
| `DATABASE_PASSWORD`       | 1 valor                                                       |
| `STOREFRONT_PROXY_SECRET` | 1 valor (mínimo 32 caracteres; o mesmo no `strapi` e no `web`) |
| `ASAAS_WEBHOOK_TOKEN`     | 1 valor (mínimo 32 caracteres; o mesmo cadastrado no Asaas)    |

Guarde todos num gerenciador de senhas. Se `APP_KEYS`, `ENCRYPTION_KEY` ou os segredos de JWT mudarem depois, as sessões caem e tokens salvos deixam de funcionar.

## 3. Configurar no Coolify

1. Acesse o Coolify (na primeira vez, `http://IP-DA-VPS:8000`) e crie a conta de administrador.
2. Em **Sources**, conecte o GitHub pela GitHub App do Coolify e dê acesso ao repositório.
3. Crie um projeto: **Projects → New**, depois **Add New Resource → Private Repository (with GitHub App)**.
4. Escolha o repositório e a branch `main`.
5. Em **Build Pack**, escolha **Docker Compose** e informe `/docker-compose.prod.yml` como arquivo.
6. Abra **Environment Variables** e preencha as variáveis da [seção 4](#4-variáveis-de-ambiente). O Coolify lista sozinho as que aparecem no compose.
   - Marque **Build Variable** em `NEXT_PUBLIC_STRAPI_URL` e `NEXT_PUBLIC_MEDIA_URL`. Elas entram no código do Next durante o build.
   - Marque **Is Literal** em `ASAAS_API_KEY`. A chave começa com `$` e, sem isso, o compose tenta interpretá-la como variável.
7. Configure os domínios de cada serviço (o número depois de `:` é a porta do container, não aparece para a cliente):
   - `web`: `https://loja.com.br:3000` (e `https://www.loja.com.br:3000`, se usar `www`).
   - `strapi`: `https://api.loja.com.br:1337`.
   - `postgres` e `backup`: sem domínio.
8. Clique em **Deploy**. O primeiro build demora alguns minutos. O Coolify emite os certificados HTTPS sozinho.
9. Em **Webhooks / Advanced**, deixe **Auto Deploy** ligado para publicar a cada push na `main`.

### 3.1 Primeiro acesso ao painel

Logo depois do primeiro deploy, abra `https://api.loja.com.br/admin` e crie o usuário administrador. Faça isso na hora: até existir um administrador, qualquer pessoa que abrir essa página pode criar o primeiro.

Depois, no painel, confira as permissões públicas da API (Settings → Users & Permissions → Roles → Public) como no ambiente de desenvolvimento.

### 3.2 Webhook do Asaas

No painel do Asaas, em **Integrações → Webhooks**, cadastre:

- URL: `https://api.loja.com.br/api/asaas/webhook`
- Token de autenticação: o mesmo valor de `ASAAS_WEBHOOK_TOKEN`.
- Eventos de cobrança e de checkout.

Use a conta sandbox com `ASAAS_ENVIRONMENT=sandbox` até validar uma compra completa. Depois troque a chave e o ambiente para produção.

## 4. Variáveis de ambiente

### 4.1 `strapi`

| Variável | Exemplo | Obrigatória | O que faz |
| --- | --- | --- | --- |
| `STRAPI_PUBLIC_URL` | `https://api.loja.com.br` | sim | URL pública do Strapi. Usada pelo painel e nas URLs de imagem enviadas ao Asaas. |
| `IS_PROXIED` | `true` | não (padrão `true` no compose) | Faz o Strapi confiar no Traefik e usar o último IP do `X-Forwarded-For`. |
| `CORS_ORIGINS` | `https://loja.com.br,https://www.loja.com.br` | sim | Origens que podem chamar a API pelo navegador, separadas por vírgula. |
| `APP_KEYS` | `a,b,c,d` | sim | Chaves de sessão do Strapi. |
| `API_TOKEN_SALT` | segredo | sim | Sal dos tokens de API. |
| `ADMIN_JWT_SECRET` | segredo | sim | Assina o login do painel. |
| `TRANSFER_TOKEN_SALT` | segredo | sim | Sal dos tokens de transferência. |
| `JWT_SECRET` | segredo | sim | Assina o login das clientes. |
| `ENCRYPTION_KEY` | segredo | sim | Criptografa dados guardados pelo Strapi. |
| `DATABASE_NAME` | `strapi` | não (padrão `strapi`) | Nome do banco. O mesmo valor vale para `postgres` e `backup`. |
| `DATABASE_USERNAME` | `strapi` | não (padrão `strapi`) | Usuário do banco. |
| `DATABASE_PASSWORD` | segredo | sim | Senha do banco. |
| `ASAAS_API_KEY` | `$aact_...` | sim para vender | Chave da API do Asaas. Marque **Is Literal** no Coolify. |
| `ASAAS_ENVIRONMENT` | `sandbox` ou `production` | não (padrão `sandbox`) | Ambiente do Asaas. |
| `ASAAS_WEBHOOK_TOKEN` | segredo | sim para vender | Token que o Asaas envia no webhook. Mínimo 32 caracteres. |
| `STORE_PUBLIC_URL` | `https://loja.com.br` | sim | URL pública da loja (links de e-mail e retorno do pagamento). Precisa ser `https`. |
| `STOREFRONT_PROXY_SECRET` | segredo | sim | Segredo compartilhado com o `web`. Com ele, o limite do checkout conta o IP de cada cliente. |
| `RESEND_API_KEY` | `re_...` | sim para e-mails | Chave do Resend. Sem ela, os e-mails ficam desligados. |
| `EMAIL_FROM` | `Embare Pearls <contato@loja.com.br>` | sim para e-mails | Remetente dos e-mails. O domínio precisa estar verificado no Resend. |
| `STORE_NOTIFICATION_EMAIL` | `pedidos@loja.com.br` | não | Recebe o aviso de cada pedido novo. |
| `MELHOR_ENVIO_TOKEN` | token | sim para frete | Token da API do Melhor Envio. |
| `MELHOR_ENVIO_SANDBOX` | `true` ou `false` | não (padrão `true`) | Usa o sandbox do Melhor Envio. |
| `MELHOR_ENVIO_FROM_ZIPCODE` | `01001000` | sim para frete | CEP de origem dos envios. |
| `MELHOR_ENVIO_FROM_NAME` | `Embare Pearls` | sim para etiqueta | Nome do remetente. |
| `MELHOR_ENVIO_FROM_DOCUMENT` | CNPJ ou CPF | sim para etiqueta | Documento do remetente. |
| `MELHOR_ENVIO_FROM_EMAIL` | `contato@loja.com.br` | sim para etiqueta | E-mail do remetente. |
| `MELHOR_ENVIO_FROM_PHONE` | `11999999999` | sim para etiqueta | Telefone do remetente. |
| `MELHOR_ENVIO_FROM_ADDRESS` | `Rua X` | sim para etiqueta | Rua do remetente. |
| `MELHOR_ENVIO_FROM_NUMBER` | `100` | sim para etiqueta | Número. |
| `MELHOR_ENVIO_FROM_DISTRICT` | `Centro` | sim para etiqueta | Bairro. |
| `MELHOR_ENVIO_FROM_CITY` | `São Paulo` | sim para etiqueta | Cidade. |
| `MELHOR_ENVIO_FROM_STATE` | `SP` | sim para etiqueta | UF. |
| `R2_ACCOUNT_ID` | `a1b2c3...` | sim em produção | Account ID da Cloudflare. Também usado pelo `backup`. |
| `R2_ACCESS_KEY_ID` | chave | sim em produção | Access Key ID do token do R2. Também usado pelo `backup`. |
| `R2_SECRET_ACCESS_KEY` | segredo | sim em produção | Secret Access Key do token do R2. Também usado pelo `backup`. |
| `R2_BUCKET` | `embare-imagens` | sim em produção | Bucket público das imagens. |
| `R2_PUBLIC_URL` | `https://imagens.loja.com.br` | sim em produção | URL pública do bucket de imagens, sem barra no fim. |

As cinco variáveis `R2_*` do Strapi andam juntas. Todas vazias: o Strapi grava as imagens dentro do container, e elas **somem no próximo deploy**. Só algumas preenchidas: o Strapi não sobe e diz quais faltam.

O compose já define `HOST`, `PORT`, `DATABASE_CLIENT`, `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_SSL` e `STRAPI_TELEMETRY_DISABLED`. Não precisa cadastrar.

### 4.2 `web`

| Variável | Exemplo | Obrigatória | O que faz |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_STRAPI_URL` | `https://api.loja.com.br` | sim (Build Variable) | Endereço do Strapi, usado no navegador e no servidor do Next. Entra no build: mudou, precisa de novo deploy. |
| `NEXT_PUBLIC_MEDIA_URL` | `https://imagens.loja.com.br` | sim em produção (Build Variable) | Domínio das imagens no R2. Mesmo valor de `R2_PUBLIC_URL`. Libera o otimizador de imagens do Next para esse domínio. |
| `STOREFRONT_PROXY_SECRET` | segredo | sim | Mesmo valor do `strapi`. Fica só no servidor do Next. |

### 4.3 `postgres`

Usa `DATABASE_NAME`, `DATABASE_USERNAME` e `DATABASE_PASSWORD` (os mesmos do `strapi`). Os dados ficam no volume `postgres-data`.

### 4.4 `backup`

| Variável | Exemplo | Obrigatória | O que faz |
| --- | --- | --- | --- |
| `R2_BACKUP_BUCKET` | `embare-backups` | sim | Bucket **privado** dos backups. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | — | sim | Os mesmos do `strapi`. O token precisa ter acesso aos dois buckets. |
| `DATABASE_NAME`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` | — | sim | Os mesmos do `strapi`. |

O compose fixa `TZ=America/Sao_Paulo`, `BACKUP_TIME=03:00` e `BACKUP_KEEP=30`. Sem as variáveis do R2, o serviço `backup` para na subida e mostra no log qual falta.

## 5. Atualizar a loja

1. Faça o merge na `main` e dê push.
2. O Coolify recebe o aviso do GitHub, monta as imagens de novo e troca os containers.
3. Acompanhe em **Deployments**. Se algo der errado, use **Rollback** para voltar à versão anterior.

Mudou uma variável `NEXT_PUBLIC_*`? Faça um novo deploy (**Redeploy**). Reiniciar o container não basta, porque elas entram no build.

## 6. Backups

O serviço `backup` roda todo dia às 03:00 (horário de Brasília):

1. Gera um dump do banco com `pg_dump` em formato custom, já compactado (gzip).
2. Envia para `backups/embare-AAAA-MM-DD_HHMMSS.dump` no bucket de backups.
3. Apaga os mais antigos e mantém os 30 últimos.

O log fica em **Logs** do serviço `backup` no Coolify. Nenhum segredo aparece no log.

Para rodar um backup na hora (por exemplo, antes de uma mudança grande), abra o **Terminal** do serviço `backup` no Coolify e rode:

```sh
backup.sh
```

### 6.1 Restaurar um backup

A restauração **substitui todos os dados atuais** do banco.

1. No Coolify, pare o serviço `strapi` (**Stop**). Assim nada grava no banco durante a restauração.
2. Abra o **Terminal** do serviço `backup`.
3. Veja os backups disponíveis (o mais novo aparece primeiro):

   ```sh
   restore.sh
   ```

4. Restaure o escolhido:

   ```sh
   restore.sh embare-2027-01-15_030000.dump
   ```

   O script baixa o arquivo do R2 e roda `pg_restore --clean --if-exists --no-owner --single-transaction`. Se algo falhar, nada muda no banco.
5. Inicie o `strapi` de novo (**Start**) e confira o painel e a loja.

Sem o container `backup` (por exemplo, restaurando em outra máquina):

```sh
# 1. Baixe o arquivo pelo painel da Cloudflare (R2 → bucket de backups → backups/)
# 2. Restaure num Postgres 16
pg_restore --clean --if-exists --no-owner --single-transaction \
  --host=HOST --username=USUARIO --dbname=BANCO embare-2027-01-15_030000.dump
```

Teste uma restauração de vez em quando num banco separado. Backup que nunca foi restaurado não é garantia.

## 7. Cuidados com o servidor

- **Firewall.** No hPanel da Hostinger (VPS → Firewall), deixe entrar só as portas 22 (SSH), 80 e 443. Depois de dar um domínio ao próprio Coolify (Settings → Instance's Domain), feche a porta 8000.
- **SSH.** Use chave SSH e desligue o login por senha.
- **Atualizações do sistema.** Uma vez por mês: `sudo apt update && sudo apt upgrade`, e reinicie a VPS se o kernel mudar.
- **Atualizações do Coolify.** O Coolify avisa no painel quando há versão nova. Atualize por lá, de preferência fora do horário de vendas.
- **Espaço em disco.** Imagens Docker antigas acumulam. O Coolify limpa sozinho, mas confira em **Servers → Disk usage** de vez em quando.
- **Backups da VPS.** O backup diário cobre o banco; as imagens já estão no R2. O snapshot semanal da Hostinger é um extra, não substitui o backup do banco.

## 8. Rodar a stack de produção localmente

Para testar as imagens na sua máquina, sem Coolify:

```sh
# arquivo com valores de teste (nunca chaves reais)
cat > /tmp/embare-local.env <<'EOF'
DATABASE_PASSWORD=senha-local
APP_KEYS=a,b,c,d
API_TOKEN_SALT=local
ADMIN_JWT_SECRET=local
TRANSFER_TOKEN_SALT=local
JWT_SECRET=local
ENCRYPTION_KEY=local
STRAPI_PUBLIC_URL=http://localhost:13370
CORS_ORIGINS=http://localhost:13000
STORE_PUBLIC_URL=https://loja.test
STOREFRONT_PROXY_SECRET=segredo-local-com-pelo-menos-32-caracteres
NEXT_PUBLIC_STRAPI_URL=http://strapi:1337
EOF

docker compose -p embare-local -f docker-compose.prod.yml -f deploy/docker-compose.local.yml \
  --env-file /tmp/embare-local.env up -d --build postgres strapi web
```

- Strapi: `http://localhost:13370/admin` (porta muda com `LOCAL_STRAPI_PORT`).
- Loja: `http://localhost:13000` (porta muda com `LOCAL_WEB_PORT`).

Com `NEXT_PUBLIC_STRAPI_URL=http://strapi:1337`, as páginas montadas no servidor do Next funcionam, mas o que o navegador chama direto (busca, por exemplo) não, porque o navegador não conhece o nome `strapi`. Para desligar tudo e apagar os dados de teste:

```sh
docker compose -p embare-local -f docker-compose.prod.yml -f deploy/docker-compose.local.yml \
  --env-file /tmp/embare-local.env down -v
```
