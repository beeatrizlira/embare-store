import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Core } from '@strapi/strapi';
import { melhorEnvio } from './setup/melhor-envio';
import { startStrapi, stopStrapi } from './setup/strapi';
import { StrapiLabelScheduler } from '../../src/modules/checkout/infrastructure/strapi/label-scheduler';
import { RECIPIENT, createProduct } from './support/fixtures';
import { captureLogs, expectNoPersonalData } from './support/logs';
import { LABEL_URL } from './support/melhor-envio-stub';
import { adminRequest, createAdmin, orderRow, seedAdminOrder, type TestAdmin } from './support/orders-admin';

const PERSONAL_BODY = { message: `CPF ${RECIPIENT.cpf} de ${RECIPIENT.name}, ${RECIPIENT.street}, ${RECIPIENT.phone}` };

let app: Core.Strapi;
let editor: TestAdmin;

const shipping = () =>
  app.service('api::shipping.shipping' as any) as unknown as { createLabelForOrder(orderId: number): Promise<void> };

beforeAll(async () => {
  app = await startStrapi();
  editor = await createAdmin(app, { permissions: 'super' });
});

afterAll(async () => {
  await stopStrapi(app);
});

beforeEach(async () => {
  await app.db.query('api::pedido.pedido').deleteMany({ where: {} });
});

async function paidOrder(overrides: Record<string, unknown> = {}) {
  const product = await createProduct(app, { price: 100, stock: 5 });
  return seedAdminOrder(app, overrides, [{ productId: product.publishedId, quantity: 1, unitPrice: 100 }]);
}

describe('PED-53: etiqueta automática pelo mesmo fluxo', () => {
  it('gera a etiqueta, libera a trava e registra que foi automática', async () => {
    const info = vi.spyOn(app.log, 'info');
    try {
      const order = await paidOrder();

      await shipping().createLabelForOrder(order.id);

      expect(await orderRow(app, order.id)).toMatchObject({ melhor_envio_label_url: LABEL_URL, melhor_envio_lock_at: null });
      expect(info.mock.calls.map((call) => String(call[0]))).toContain(`[pedidos-admin] pedido ${order.id}: generateLabel automática`);
    } finally {
      info.mockRestore();
    }
  });

  it('com a trava ocupada não chama o Melhor Envio e não falha', async () => {
    const order = await paidOrder({ melhor_envio_lock_at: new Date(Date.now() - 30_000) });

    await expect(shipping().createLabelForOrder(order.id)).resolves.toBeUndefined();

    expect(melhorEnvio.calls).toEqual([]);
  });

  it('pedido que já tem etiqueta ou não está pago é ignorado sem chamar o Melhor Envio', async () => {
    const labeled = await paidOrder({ melhor_envio_label_url: 'https://melhorenvio.test/antiga.pdf' });
    const unpaid = await paidOrder({ status: 'pending_payment', paymentStatus: 'unpaid', paidAt: null });

    await expect(shipping().createLabelForOrder(labeled.id)).resolves.toBeUndefined();
    await expect(shipping().createLabelForOrder(unpaid.id)).resolves.toBeUndefined();

    expect(melhorEnvio.calls).toEqual([]);
  });

  it('automática que falhou depois da compra e manual em seguida: uma compra no total', async () => {
    const order = await paidOrder();
    melhorEnvio.failOn('/api/v2/me/shipment/print', 500, PERSONAL_BODY);

    const logs = captureLogs(app);
    try {
      await expect(shipping().createLabelForOrder(order.id)).rejects.toMatchObject({ name: 'LabelFailedError', stage: 'print' });
      expectNoPersonalData(logs.allText());
    } finally {
      logs.restore();
    }
    expect(await orderRow(app, order.id)).toMatchObject({ melhor_envio_label_url: null, melhor_envio_lock_at: null });

    melhorEnvio.clearFailures();
    const response = await adminRequest('POST', `/orders/${order.id}/label`, editor.token);

    expect(response.status).toBe(200);
    expect(response.body.data.shipping.labelUrl).toBe(LABEL_URL);
    expect(melhorEnvio.purchases()).toBe(1);
  });

  it('PED-60: falha da automática pelo agendador do pagamento não leva dado da cliente a nenhum log', async () => {
    const order = await paidOrder();
    melhorEnvio.failOn('/api/v2/me/cart', 422, PERSONAL_BODY);
    const logs = captureLogs(app);
    try {
      new StrapiLabelScheduler(app).schedule(order.id);
      const deadline = Date.now() + 10_000;
      while (!logs.lines('error').some((line) => line.includes('[melhorenvio]')) && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      expect(logs.lines('error')).toEqual([
        `[pedidos-admin] etiqueta do pedido ${order.id} falhou na etapa createCart (Melhor Envio HTTP 422)`,
        `[melhorenvio] falha ao gerar etiqueta do pedido ${order.id}`,
      ]);
      expectNoPersonalData(logs.allText());
    } finally {
      logs.restore();
    }
  });
});
