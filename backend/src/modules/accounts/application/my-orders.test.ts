import { beforeEach, describe, expect, it } from 'vitest';
import { NotFoundError } from './errors';
import { GetMyOrder, ListMyOrders, ORDERS_PAGE_SIZE } from './my-orders';
import { FakeCustomerOrders, type FakeOrderRecord } from './testing/fakes';

const OWNER = { userId: 7, email: 'ana@cliente.test' };

function order(index: number, overrides: Partial<FakeOrderRecord> = {}): FakeOrderRecord {
  const day = String(index).padStart(2, '0');
  return {
    userId: 7,
    customerEmail: 'ana@cliente.test',
    row: {
      orderNumber: `PED-${day}`,
      createdAt: `2026-12-${day}T12:00:00.000Z`,
      status: 'paid',
      total: '100.00',
      paymentMethod: 'pix',
      items: [{ productName: 'Anel', variantDescription: null, quantity: 1, lineTotal: '100.00' }],
      subtotal: '100.00',
      recipient_address: { street: 'Rua A', number: '1', neighborhood: 'Centro', city: 'São Paulo', state: 'SP', zipcode: '01001000' },
    },
    ...overrides,
  };
}

let orders: FakeCustomerOrders;

const list = (page: unknown) => new ListMyOrders({ orders }).execute({ ...OWNER, page });
const find = (orderNumber: unknown) => new GetMyOrder({ orders }).execute({ ...OWNER, orderNumber });

beforeEach(() => {
  orders = new FakeCustomerOrders(Array.from({ length: 12 }, (_, index) => order(index + 1)));
});

describe('CONTA-27: lista paginada', () => {
  it('10 por página, do mais recente ao mais antigo, com a paginação', async () => {
    const first = await list(1);

    expect(ORDERS_PAGE_SIZE).toBe(10);
    expect(first.rows.map((row) => row.orderNumber)).toEqual([
      'PED-12', 'PED-11', 'PED-10', 'PED-09', 'PED-08', 'PED-07', 'PED-06', 'PED-05', 'PED-04', 'PED-03',
    ]);
    expect(first.rows[0]).toEqual({ orderNumber: 'PED-12', createdAt: '2026-12-12T12:00:00.000Z', status: 'paid', total: 100 });
    expect(first).toMatchObject({ page: 1, pageSize: 10, pageCount: 2, total: 12 });

    const second = await list('2');
    expect(second.rows.map((row) => row.orderNumber)).toEqual(['PED-02', 'PED-01']);
    expect(second).toMatchObject({ page: 2, pageSize: 10, pageCount: 2, total: 12 });
  });

  it('página inválida vira 1', async () => {
    for (const page of [undefined, '', 'abc', 0, -3, '1.5', 2.5]) {
      expect((await list(page)).page).toBe(1);
    }
    expect(orders.calls.every((call) => call.page === 1 && call.pageSize === 10)).toBe(true);
  });

  it('repassa ao repositório o id e o e-mail da conta', async () => {
    await list(1);

    expect(orders.calls).toEqual([{ owner: OWNER, page: 1, pageSize: 10 }]);
  });
});

describe('CONTA-29: sem pedidos', () => {
  it('lista vazia com uma página', async () => {
    orders = new FakeCustomerOrders();

    await expect(list(1)).resolves.toEqual({ rows: [], page: 1, pageSize: 10, pageCount: 1, total: 0 });
  });
});

describe('CONTA-30: detalhe do pedido', () => {
  it('devolve o detalhe pelo número, repassando o id e o e-mail da conta', async () => {
    const detail = await find('PED-03');

    expect(detail).toMatchObject({ orderNumber: 'PED-03', paymentMethod: 'pix', total: 100, subtotal: 100 });
    expect(detail.items).toEqual([{ productName: 'Anel', variantDescription: null, quantity: 1, lineTotal: 100 }]);
    expect(orders.calls).toEqual([{ owner: OWNER, orderNumber: 'PED-03' }]);
  });
});

describe('CONTA-31: pedido inexistente ou de outra pessoa', () => {
  it('pedido de outra conta → NotFound', async () => {
    orders.records.push(order(20, { userId: 8, customerEmail: 'ana@cliente.test' }));
    orders.records.push(order(21, { userId: null, customerEmail: 'bia@cliente.test' }));

    await expect(find('PED-20')).rejects.toBeInstanceOf(NotFoundError);
    await expect(find('PED-21')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('número inexistente ou ausente → NotFound', async () => {
    for (const orderNumber of ['PED-99', '', undefined, 42]) {
      await expect(find(orderNumber)).rejects.toBeInstanceOf(NotFoundError);
    }
  });
});
