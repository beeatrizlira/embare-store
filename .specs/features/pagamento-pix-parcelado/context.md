# Pagamento com Pix e cartão parcelado — Contexto

**Gathered:** 2026-12-16
**Spec:** `.specs/features/pagamento-pix-parcelado/spec.md`
**Status:** Ready for design

---

## Feature Boundary

A cliente escolhe Pix (5% de desconto) ou cartão (até 6x sem juros) no nosso checkout, paga no Stripe e vê o status real do pedido na página de sucesso. O servidor calcula todos os valores.

---

## Implementation Decisions

### Parcelamento

- Até 6x sem juros; a loja absorve a taxa.

### Pix

- Desconto de 5%.
- QR Code válido por 30 minutos.

### Estoque

- Não reservar durante o Pix pendente. Pedido pago sem estoque entra em revisão (comportamento já existente).

### Contexto do negócio (decisões da sessão)

- A loja vende com CNPJ/MEI.
- Clientes terão conta; e-mails via Resend (features seguintes).
- Qualidade pedida pela usuária: TDD, DDD, clean code, arquitetura limpa e segurança.

### Agent's Discretion

- Base do desconto Pix, acúmulo com cupom, ritmo da página de sucesso: defaults registrados na spec.

### Declined / Undiscussed Gray Areas → Assumptions

- Limite de 6x e "sem juros" dependem da configuração do Stripe no Brasil, não documentada publicamente: registrado como assumption a confirmar em modo de teste.

---

## Specific References

No specific requirements - open to standard approaches.

---

## Deferred Ideas

- Reserva de estoque durante o Pix pendente (descartada por ora; reavaliar se houver venda de peça única com frequência).
