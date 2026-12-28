import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Core } from '@strapi/strapi';
import { asaas } from './setup/asaas';
import { startStrapi, stopStrapi } from './setup/strapi';
import { createPendingOrder, createProduct, orderById, stocksOf } from './support/fixtures';
import { sendAsaasNotice } from './support/http';
import { captureLogs, expectNoPersonalData, type CapturedLogs } from './support/logs';
import { installResendStub } from './support/resend-stub';

const API_KEY = 're_chave_de_teste_do_resend';
const FROM = 'Embare Pearls <pedidos@loja.test>';
const STORE_EMAIL = 'dona@loja.test';
const CUSTOMER_EMAIL = 'cliente@teste.local';
const EMAIL_ENV = { RESEND_API_KEY: API_KEY, EMAIL_FROM: FROM, STORE_NOTIFICATION_EMAIL: STORE_EMAIL };

const resend = installResendStub();
let app: Core.Strapi;
let logs: CapturedLogs;

beforeAll(async () => {
  app = await startStrapi();
});

afterAll(async () => {
  await stopStrapi(app);
  resend.restore();
});

beforeEach(() => {
  resend.reset();
  for (const [name, value] of Object.entries(EMAIL_ENV)) vi.stubEnv(name, value);
  logs = captureLogs(app);
});

afterEach(() => {
  logs.restore();
  vi.unstubAllEnvs();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 500));

async function paidByWebhook(options: { stock?: number } = {}) {
  const product = await createProduct(app, { price: 100, stock: options.stock ?? 3 });
  const checkoutId = `chk_mail_${Math.random().toString(36).slice(2, 10)}`;
  const order = await createPendingOrder(app, {
    productId: product.publishedId,
    unitPrice: 100,
    paymentMethod: 'pix',
    paymentCheckoutId: checkoutId,
  });
  asaas.setPayments(checkoutId, [{ status: 'RECEIVED', value: 100 }]);
  const target = { checkoutId, orderId: order.id };
  const response = await sendAsaasNotice('CHECKOUT_PAID', target);
  expect(response.status).toBe(200);
  return { order, product, target };
}

describe('MAIL-01, MAIL-07, MAIL-11 e MAIL-13: pagamento confirmado pelo webhook', () => {
  it('envia a confirmação à cliente e o aviso à loja pelo Resend, depois de gravar o pagamento', async () => {
    const { order } = await paidByWebhook();

    await vi.waitFor(() => expect(resend.calls).toHaveLength(2), { timeout: 5_000 });

    expect(await orderById(app, order.id)).toMatchObject({ status: 'paid', paymentStatus: 'paid' });
    const [confirmation] = resend.to(CUSTOMER_EMAIL);
    const [notice] = resend.to(STORE_EMAIL);
    expect(confirmation.authorization).toBe(`Bearer ${API_KEY}`);
    expect(confirmation.body).toMatchObject({ from: FROM, subject: `Pedido ${order.orderNumber} confirmado — Embare Pearls` });
    expect(confirmation.body.text).toContain(`Acompanhar pedido: https://loja.test/checkout/sucesso?pedido=`);
    expect(notice.body).toMatchObject({ from: FROM, subject: `Novo pedido ${order.orderNumber} — R$ 100,00` });
    expect(notice.body.text).toContain(`Abrir no admin: http://127.0.0.1:1340/admin/pedidos/${order.id}`);
    expect(logs.lines('info')).toEqual(
      expect.arrayContaining([
        `[email] pedido ${order.id}: confirmação enviada`,
        `[email] pedido ${order.id}: aviso da loja enviado`,
      ]),
    );
  });
});

describe('MAIL-05 e MAIL-08: pagamento sem estoque', () => {
  it('a cliente recebe a confirmação e a loja recebe o aviso de revisão com o motivo', async () => {
    const { order } = await paidByWebhook({ stock: 0 });

    await vi.waitFor(() => expect(resend.calls).toHaveLength(2), { timeout: 5_000 });

    expect(resend.to(CUSTOMER_EMAIL)[0].body.subject).toBe(`Pedido ${order.orderNumber} confirmado — Embare Pearls`);
    const [notice] = resend.to(STORE_EMAIL);
    expect(notice.body.subject).toBe(`Pedido ${order.orderNumber} precisa de revisão`);
    expect(notice.body.text).toContain('Pagamento confirmado sem estoque suficiente');
  });
});

describe('MAIL-17: webhook repetido', () => {
  it('não envia e-mail de novo', async () => {
    const { target } = await paidByWebhook();
    await vi.waitFor(() => expect(resend.calls).toHaveLength(2), { timeout: 5_000 });

    const again = await sendAsaasNotice('CHECKOUT_PAID', target);
    await settle();

    expect(again.status).toBe(200);
    expect(resend.calls).toHaveLength(2);
  });
});

describe('MAIL-14, MAIL-15 e MAIL-22: Resend fora do ar', () => {
  it.each([
    [500, 'Resend HTTP 500'],
    ['network' as const, 'Resend sem resposta'],
  ])('com falha %s o pedido fica pago, o estoque baixa, a etiqueta é agendada e cada e-mail vira um log', async (failure, reason) => {
    resend.fail(failure);
    const shipping = app.service('api::shipping.shipping' as any) as unknown as { createLabelForOrder(id: number): Promise<void> };
    const label = vi.spyOn(shipping, 'createLabelForOrder').mockResolvedValue(undefined);

    const { order, product } = await paidByWebhook();

    await vi.waitFor(() => expect(logs.lines('error').filter((line) => line.startsWith('[email]'))).toHaveLength(2), {
      timeout: 5_000,
    });
    expect(logs.lines('error')).toEqual(
      expect.arrayContaining([
        `[email] pedido ${order.id}: falha ao enviar confirmação (${reason})`,
        `[email] pedido ${order.id}: falha ao enviar aviso da loja (${reason})`,
      ]),
    );
    expect(resend.calls).toHaveLength(2);
    expect(await orderById(app, order.id)).toMatchObject({ status: 'paid', paymentStatus: 'paid', stockApplied: true });
    expect(await stocksOf(app, 'product', product.documentId)).toEqual([2, 2]);
    expect(label).toHaveBeenCalledWith(order.id);
    label.mockRestore();
  });
});

describe('MAIL-22 e MAIL-23: logs', () => {
  it('não têm dado pessoal, e-mail da loja nem a chave do Resend', async () => {
    resend.fail(422);
    await paidByWebhook();
    await vi.waitFor(() => expect(logs.lines('error').filter((line) => line.startsWith('[email]'))).toHaveLength(2), {
      timeout: 5_000,
    });

    const text = logs.allText();
    expectNoPersonalData(text);
    expect(text).not.toContain(STORE_EMAIL);
    expect(text).not.toContain(API_KEY);
  });
});

describe('MAIL-18: sem a chave do Resend', () => {
  it('confirma o pagamento sem tentar enviar e-mail', async () => {
    vi.stubEnv('RESEND_API_KEY', '');

    const { order } = await paidByWebhook();
    await settle();

    expect(await orderById(app, order.id)).toMatchObject({ status: 'paid' });
    expect(resend.calls).toEqual([]);
  });

  it('o bootstrap registra o aviso de envio desligado', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    const { default: lifecycle } = await import('../../src/index');

    await lifecycle.bootstrap({ strapi: app });

    expect(logs.lines('warn')).toContain('[email] envio desligado: falta RESEND_API_KEY');
  });
});

describe('MAIL-19: sem o e-mail da loja', () => {
  it('envia só a confirmação da cliente', async () => {
    vi.stubEnv('STORE_NOTIFICATION_EMAIL', '');

    await paidByWebhook();
    await vi.waitFor(() => expect(resend.calls).toHaveLength(1), { timeout: 5_000 });
    await settle();

    expect(resend.calls.map((call) => call.body.to)).toEqual([[CUSTOMER_EMAIL]]);
  });

  it('o bootstrap registra o aviso de aviso da loja desligado', async () => {
    vi.stubEnv('STORE_NOTIFICATION_EMAIL', '');
    const { default: lifecycle } = await import('../../src/index');

    await lifecycle.bootstrap({ strapi: app });

    expect(logs.lines('warn')).toContain('[email] aviso da loja desligado: falta STORE_NOTIFICATION_EMAIL');
  });
});

describe('MAIL-12: sem URL pública do Strapi', () => {
  it('o aviso da loja sai sem o link do admin', async () => {
    vi.stubEnv('STRAPI_PUBLIC_URL', '');
    vi.stubEnv('PUBLIC_URL', '');

    await paidByWebhook();
    await vi.waitFor(() => expect(resend.to(STORE_EMAIL)).toHaveLength(1), { timeout: 5_000 });

    expect(resend.to(STORE_EMAIL)[0].body.text).not.toContain('Abrir no admin');
  });
});
