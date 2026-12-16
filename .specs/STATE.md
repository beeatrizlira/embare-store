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

## Handoff

- **Feature**: `.specs/features/pagamento-pix-parcelado`
- **Phase / Task**: Execute concluído; Verifier PASS na rodada 2 (`validation.md`)
- **Completed**: T1–T25 + correção do Verifier (0aa69c1)
- **In-progress** (file:line): none
- **Next step**: UAT manual no Stripe em modo de teste (Pix, cartão parcelado, Pix expirado); depois decidir push/merge do branch
- **Blockers**: chaves de teste do Stripe e configuração do painel (eventos async_payment_*, parcelamento 6x) dependem da usuária
- **Uncommitted files**: `CHECKLIST-LANCAMENTO.md`
- **Branch**: feat/pagamento-pix-parcelado (local, não enviado)
