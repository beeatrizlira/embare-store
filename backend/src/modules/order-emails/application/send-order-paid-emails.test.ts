import { beforeEach, describe, expect, it } from 'vitest';
import type { OrderEmailData } from '../domain/order-email';
import { orderEmailData } from '../domain/testing';
import type { OrderEmailsConfig } from './ports';
import { SendOrderPaidEmails } from './send-order-paid-emails';
import { FakeEmailSender, FakeLogger, FakeOrderEmailSource } from './testing/fakes';

const CONFIG: OrderEmailsConfig = {
  from: 'Embare Pearls <pedidos@loja.test>',
  storeEmail: 'dona@loja.test',
  storePublicUrl: 'https://loja.test',
  strapiPublicUrl: 'https://api.loja.test',
};

let sender: FakeEmailSender;
let logger: FakeLogger;

const run = async (order: OrderEmailData | null, config: Partial<OrderEmailsConfig> = {}) => {
  const source = new FakeOrderEmailSource(order ? [order] : []);
  await new SendOrderPaidEmails({ source, sender, logger, config: { ...CONFIG, ...config } }).execute(12);
};

const sentTo = (to: string) => sender.sent.find((message) => message.to === to);

beforeEach(() => {
  sender = new FakeEmailSender();
  logger = new FakeLogger();
});

describe('MAIL-01, MAIL-06 e MAIL-07: pedido pago sem revisão', () => {
  it('envia a confirmação à cliente e o aviso à loja, os dois com o remetente configurado', async () => {
    await run(orderEmailData());

    expect(sender.sent).toHaveLength(2);
    expect(sentTo('ana@cliente.test')).toMatchObject({
      from: 'Embare Pearls <pedidos@loja.test>',
      subject: 'Pedido PED-20261228-ABC123 confirmado — Embare Pearls',
    });
    expect(sentTo('dona@loja.test')).toMatchObject({
      from: 'Embare Pearls <pedidos@loja.test>',
      subject: 'Novo pedido PED-20261228-ABC123 — R$ 1.344,70',
    });
  });

  it('MAIL-04: a confirmação aponta para a página de status com o token público', async () => {
    await run(orderEmailData());

    expect(sentTo('ana@cliente.test')?.text).toContain(
      'Acompanhar pedido: https://loja.test/checkout/sucesso?pedido=tokenPublicoDoPedido12',
    );
  });

  it('registra cada envio só com o id do pedido e o tipo', async () => {
    await run(orderEmailData());

    expect(logger.infos).toEqual([
      '[email] pedido 12: confirmação enviada',
      '[email] pedido 12: aviso da loja enviado',
    ]);
  });
});

describe('MAIL-05 e MAIL-08: pedido pago em revisão', () => {
  it('a cliente recebe a mesma confirmação e a loja recebe o aviso de revisão', async () => {
    await run(orderEmailData({ needsReview: true, reviewReason: 'Sem estoque.' }));

    expect(sentTo('ana@cliente.test')?.subject).toBe('Pedido PED-20261228-ABC123 confirmado — Embare Pearls');
    expect(sentTo('ana@cliente.test')?.text).not.toContain('revisão');
    expect(sentTo('dona@loja.test')?.subject).toBe('Pedido PED-20261228-ABC123 precisa de revisão');
    expect(sentTo('dona@loja.test')?.text).toContain('Motivo: Sem estoque.');
  });
});

describe('MAIL-11 e MAIL-12: link do admin no aviso', () => {
  it('com a URL pública do Strapi, aponta para o pedido no admin', async () => {
    await run(orderEmailData());

    expect(sentTo('dona@loja.test')?.text).toContain('Abrir no admin: https://api.loja.test/admin/pedidos/12');
  });

  it('sem a URL pública do Strapi, sai sem link', async () => {
    await run(orderEmailData(), { strapiPublicUrl: null });

    expect(sentTo('dona@loja.test')?.text).not.toContain('Abrir no admin');
  });
});

describe('MAIL-14 e MAIL-16: falha num dos envios', () => {
  it('falha da confirmação vira log com o status e o aviso da loja sai mesmo assim', async () => {
    sender.failFor('ana@cliente.test', 500);

    await run(orderEmailData());

    expect(logger.errors).toEqual(['[email] pedido 12: falha ao enviar confirmação (Resend HTTP 500)']);
    expect(sender.sent.map((message) => message.to)).toEqual(['dona@loja.test']);
    expect(sender.attempts).toEqual(['ana@cliente.test', 'dona@loja.test']);
  });

  it('falha sem resposta do aviso vira log "sem resposta" e a confirmação sai mesmo assim', async () => {
    sender.failFor('dona@loja.test', null);

    await run(orderEmailData());

    expect(logger.errors).toEqual(['[email] pedido 12: falha ao enviar aviso da loja (Resend sem resposta)']);
    expect(sender.sent.map((message) => message.to)).toEqual(['ana@cliente.test']);
  });
});

describe('MAIL-19: sem e-mail da loja configurado', () => {
  it('envia só a confirmação da cliente', async () => {
    await run(orderEmailData(), { storeEmail: null });

    expect(sender.sent.map((message) => message.to)).toEqual(['ana@cliente.test']);
  });
});

describe('MAIL-26: pedido sem e-mail da cliente', () => {
  it('não envia a confirmação, registra o aviso e envia o aviso da loja', async () => {
    await run(orderEmailData({ customerEmail: null }));

    expect(logger.warnings).toEqual(['[email] pedido 12: confirmação sem destinatário']);
    expect(sender.sent.map((message) => message.to)).toEqual(['dona@loja.test']);
  });
});

describe('pedido que não existe mais', () => {
  it('não envia nada e registra o aviso', async () => {
    await run(null);

    expect(sender.sent).toEqual([]);
    expect(logger.warnings).toEqual(['[email] pedido 12: não encontrado']);
  });
});

describe('MAIL-22: logs sem dado pessoal', () => {
  it('nenhum log tem e-mail, nome ou endereço da cliente, nem em caso de falha', async () => {
    sender.failFor('ana@cliente.test', 422);
    sender.failFor('dona@loja.test', null);

    await run(orderEmailData());

    const logs = logger.allText();
    for (const personal of ['ana@cliente.test', 'Ana', 'Souza', 'Rua das Flores', '20040-002', 'dona@loja.test']) {
      expect(logs).not.toContain(personal);
    }
  });
});
