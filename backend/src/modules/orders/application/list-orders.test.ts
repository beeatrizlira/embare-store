import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidOrderInputError } from '../domain/errors';
import { ListOrders, parseListQuery } from './list-orders';
import { InMemoryAdminOrderRepository } from './testing/fakes';

let orders: InMemoryAdminOrderRepository;
let useCase: ListOrders;

beforeEach(() => {
  orders = new InMemoryAdminOrderRepository();
  useCase = new ListOrders({ orders });
});

describe('parseListQuery', () => {
  it('PED-07: sem parâmetros usa página 1, 20 por página e nenhum filtro', () => {
    expect(parseListQuery({})).toEqual({ status: null, needsReview: false, search: '', page: 1, pageSize: 20 });
  });

  it('PED-03: aceita cada um dos oito status como filtro', () => {
    for (const status of ['pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'canceled', 'payment_failed', 'refunded']) {
      expect(parseListQuery({ status }).status).toBe(status);
    }
  });

  it('PED-03: status vazio não filtra', () => {
    expect(parseListQuery({ status: '' }).status).toBeNull();
  });

  it.each(['pago', 'PAID', 'unpaid', ['paid']])('PED-04: recusa status fora da lista (%j)', (status) => {
    expect(() => parseListQuery({ status })).toThrow(new InvalidOrderInputError('Filtro de status inválido.'));
  });

  it('PED-05: needsReview=true filtra; outros valores não', () => {
    expect(parseListQuery({ needsReview: 'true' }).needsReview).toBe(true);
    expect(parseListQuery({ needsReview: 'false' }).needsReview).toBe(false);
    expect(parseListQuery({ needsReview: '1' }).needsReview).toBe(false);
  });

  it('PED-06: busca é aparada e vazia não filtra', () => {
    expect(parseListQuery({ q: '  Maria  ' }).search).toBe('Maria');
    expect(parseListQuery({ q: '   ' }).search).toBe('');
  });

  it('PED-65: busca com mais de 100 caracteres usa os 100 primeiros', () => {
    const q = `${'a'.repeat(100)}bcd`;
    expect(parseListQuery({ q }).search).toBe('a'.repeat(100));
  });

  it('PED-07: aceita página e tamanho válidos e limita o tamanho a 100', () => {
    expect(parseListQuery({ page: '3', pageSize: '50' })).toMatchObject({ page: 3, pageSize: 50 });
    expect(parseListQuery({ pageSize: '500' }).pageSize).toBe(100);
  });

  it.each(['0', '-1', '1.5', 'abc', ''])('PED-08: página ou tamanho inválido (%j) usa o padrão', (value) => {
    expect(parseListQuery({ page: value, pageSize: value })).toMatchObject({ page: 1, pageSize: 20 });
  });
});

describe('ListOrders', () => {
  it('PED-02: responde os pedidos do mais recente ao mais antigo, só com os campos da lista', async () => {
    const older = orders.seed({ createdAt: '2026-12-01T10:00:00.000Z' });
    const newer = orders.seed({ createdAt: '2026-12-02T10:00:00.000Z', status: 'shipped', needsReview: true, paymentMethod: 'card', total: 350.5 });

    const result = await useCase.execute({});

    expect(result.items.map((item) => item.id)).toEqual([newer.id, older.id]);
    expect(result.items[0]).toEqual({
      id: newer.id,
      orderNumber: newer.orderNumber,
      createdAt: '2026-12-02T10:00:00.000Z',
      customerName: 'Maria Silva',
      customerEmail: 'maria@exemplo.com',
      total: 350.5,
      paymentMethod: 'card',
      status: 'shipped',
      needsReview: true,
    });
  });

  it('PED-03/PED-05/PED-06: repassa os filtros e devolve só os pedidos que batem', async () => {
    orders.seed({ status: 'paid', customerName: 'Joana Lima', customerEmail: 'joana@exemplo.com' });
    const match = orders.seed({ status: 'paid', needsReview: true, customerName: 'Maria Souza' });
    orders.seed({ status: 'shipped', needsReview: true, customerName: 'Maria Costa' });

    const result = await useCase.execute({ status: 'paid', needsReview: 'true', q: 'maria' });

    expect(orders.lastQuery).toEqual({ status: 'paid', needsReview: true, search: 'maria', page: 1, pageSize: 20 });
    expect(result.items.map((item) => item.id)).toEqual([match.id]);
  });

  it('PED-07: responde a paginação com página, tamanho, total de páginas e total', async () => {
    for (let i = 0; i < 5; i++) orders.seed();

    const result = await useCase.execute({ page: '2', pageSize: '2' });

    expect(result.items).toHaveLength(2);
    expect(result.pagination).toEqual({ page: 2, pageSize: 2, pageCount: 3, total: 5 });
  });

  it('PED-66: sem resultados responde lista vazia, total 0 e uma página', async () => {
    const result = await useCase.execute({ q: 'ninguem' });

    expect(result.items).toEqual([]);
    expect(result.pagination).toEqual({ page: 1, pageSize: 20, pageCount: 1, total: 0 });
  });

  it('PED-67: sem nome da cliente usa o nome do destinatário; sem os dois, null', async () => {
    orders.seed({ customerName: null, createdAt: '2026-12-02T10:00:00.000Z' });
    orders.seed({ customerName: null, recipient: null, createdAt: '2026-12-01T10:00:00.000Z' });

    const result = await useCase.execute({});

    expect(result.items.map((item) => item.customerName)).toEqual(['Maria Silva', null]);
  });

  it('PED-04: status inválido não chega ao repositório', async () => {
    await expect(useCase.execute({ status: 'pago' })).rejects.toThrow('Filtro de status inválido.');
    expect(orders.lastQuery).toBeNull();
  });
});
