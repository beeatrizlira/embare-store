import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Core } from '@strapi/strapi';
import { CpfTakenError, EmailTakenError } from '../../src/modules/accounts/application/errors';
import { StrapiCustomerOrders } from '../../src/modules/accounts/infrastructure/strapi/customer-orders';
import { StrapiCustomerProfiles } from '../../src/modules/accounts/infrastructure/strapi/customer-profiles';
import { StrapiUserAccounts } from '../../src/modules/accounts/infrastructure/strapi/user-accounts';
import { startStrapi, stopStrapi } from './setup/strapi';
import { seedAdminOrder } from './support/orders-admin';

const USER_UID = 'plugin::users-permissions.user';
const CLIENTE_UID = 'api::cliente.cliente';
const ORDER_UID = 'api::pedido.pedido';

let app: Core.Strapi;
let users: StrapiUserAccounts;
let profiles: StrapiCustomerProfiles;
let customerOrders: StrapiCustomerOrders;
let counter = 0;

const uniqueEmail = (prefix = 'conta') => `${prefix}-${Date.now().toString(36)}${(counter += 1)}@cliente.test`;

beforeAll(async () => {
  app = await startStrapi();
  users = new StrapiUserAccounts(app);
  profiles = new StrapiCustomerProfiles(app);
  customerOrders = new StrapiCustomerOrders(app);
});

afterAll(async () => {
  await stopStrapi(app);
});

const userRow = (id: number) => app.db.query(USER_UID).findOne({ where: { id }, populate: ['role'] });

async function createUser(email = uniqueEmail(), password = 'senha-forte-1', hash = `hash-${email}`) {
  return users.create({ email, password, confirmationTokenHash: hash });
}

describe('StrapiUserAccounts.create', () => {
  it('CONTA-01: cria usuária local, não confirmada, com papel Authenticated, username igual ao e-mail e senha em hash', async () => {
    const email = uniqueEmail();

    const created = await createUser(email, 'senha-forte-1', 'hash-da-confirmacao');

    expect(created).toEqual({ id: expect.any(Number), email, confirmed: false, blocked: false });
    const row = await userRow(created.id);
    expect(row).toMatchObject({
      email,
      username: email,
      provider: 'local',
      confirmed: false,
      blocked: false,
      confirmationToken: 'hash-da-confirmacao',
    });
    expect(row.role.type).toBe('authenticated');
    expect(row.password).not.toBe('senha-forte-1');
    await expect(app.plugin('users-permissions').service('user').validatePassword('senha-forte-1', row.password)).resolves.toBe(true);
  });

  it('CONTA-03: e-mail que já tem conta (inclusive como username, em outra caixa) → EmailTakenError sem criar outra', async () => {
    const email = uniqueEmail();
    await createUser(email);
    const legacy = uniqueEmail('legado');
    await app.plugin('users-permissions').service('user').add({ username: legacy.toUpperCase(), email: `outro-${legacy}`, provider: 'local' });

    await expect(createUser(email)).rejects.toBeInstanceOf(EmailTakenError);
    await expect(createUser(legacy)).rejects.toBeInstanceOf(EmailTakenError);
    expect(await app.db.query(USER_UID).count({ where: { email } })).toBe(1);
  });

  it('CONTA-03: dois cadastros simultâneos com o mesmo e-mail criam uma conta só', async () => {
    const email = uniqueEmail();

    const results = await Promise.allSettled([createUser(email), createUser(email), createUser(email)]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    expect(rejected).toHaveLength(2);
    for (const result of rejected) expect(result.reason).toBeInstanceOf(EmailTakenError);
    expect(await app.db.query(USER_UID).count({ where: { email } })).toBe(1);
  });
});

describe('StrapiUserAccounts: buscas', () => {
  it('acha pelo e-mail sem diferenciar maiúsculas e devolve null quando não existe', async () => {
    const email = uniqueEmail();
    const created = await createUser(email);

    await expect(users.findByEmail(email)).resolves.toEqual(created);
    await expect(users.findByEmail(email.toUpperCase())).resolves.toEqual(created);
    await expect(users.findByEmail(uniqueEmail('ninguem'))).resolves.toBeNull();
  });

  it('CONTA-08: acha pelo hash de confirmação e pelo hash de nova senha', async () => {
    const created = await createUser(uniqueEmail(), 'senha-forte-1', 'hash-confirmacao-unico');
    await users.update(created.id, { resetTokenHash: 'hash-nova-senha-unico' });

    await expect(users.findByConfirmationHash('hash-confirmacao-unico')).resolves.toEqual(created);
    await expect(users.findByResetHash('hash-nova-senha-unico')).resolves.toEqual(created);
    await expect(users.findByConfirmationHash('hash-que-nao-existe')).resolves.toBeNull();
    await expect(users.findByResetHash('hash-que-nao-existe')).resolves.toBeNull();
  });
});

describe('StrapiUserAccounts.update e verifyPassword', () => {
  it('confirma, troca os hashes e grava a senha nova em hash', async () => {
    const created = await createUser();

    await users.update(created.id, { confirmed: true, confirmationTokenHash: null, resetTokenHash: null, password: 'senha-nova-2' });

    const row = await userRow(created.id);
    expect(row).toMatchObject({ confirmed: true, confirmationToken: null, resetPasswordToken: null });
    expect(row.password).not.toBe('senha-nova-2');
    await expect(users.verifyPassword(created.id, 'senha-nova-2')).resolves.toBe(true);
    await expect(users.verifyPassword(created.id, 'senha-forte-1')).resolves.toBe(false);
  });

  it('mudança parcial não mexe nos outros campos', async () => {
    const created = await createUser(uniqueEmail(), 'senha-forte-1', 'hash-parcial');

    await users.update(created.id, { resetTokenHash: 'hash-reset-parcial' });

    expect(await userRow(created.id)).toMatchObject({ confirmed: false, confirmationToken: 'hash-parcial', resetPasswordToken: 'hash-reset-parcial' });
    await expect(users.verifyPassword(created.id, 'senha-forte-1')).resolves.toBe(true);
  });

  it('usuária inexistente não confere senha', async () => {
    await expect(users.verifyPassword(999_999, 'senha-forte-1')).resolves.toBe(false);
  });
});

describe('StrapiUserAccounts.deleteWithProfile', () => {
  async function seedAccountWithOrder() {
    const created = await createUser();
    const cliente = await app.db.query(CLIENTE_UID).create({ data: { user: created.id, fullName: 'Ana Souza' } });
    const order = await seedAdminOrder(app, { customerEmail: created.email });
    await app.db.query(ORDER_UID).update({ where: { id: order.id }, data: { cliente: cliente.id } });
    return { created, cliente, order };
  }

  it('CONTA-48: apaga a cliente e a usuária e mantém o pedido com cliente nulo', async () => {
    const { created, cliente, order } = await seedAccountWithOrder();

    await users.deleteWithProfile(created.id);

    expect(await app.db.query(USER_UID).findOne({ where: { id: created.id } })).toBeNull();
    expect(await app.db.query(CLIENTE_UID).findOne({ where: { id: cliente.id } })).toBeNull();
    const kept = await app.db.query(ORDER_UID).findOne({ where: { id: order.id }, populate: ['cliente'] });
    expect(kept).toMatchObject({ orderNumber: order.orderNumber, customerEmail: created.email, status: 'paid' });
    expect(kept.cliente).toBeNull();
  });

  it('falha ao apagar a usuária desfaz a exclusão da cliente (mesma transação)', async () => {
    const { created, cliente, order } = await seedAccountWithOrder();
    const userService = app.plugin('users-permissions').service('user');
    const remove = vi.spyOn(userService, 'remove').mockRejectedValueOnce(new Error('falha ao apagar a usuária'));

    await expect(users.deleteWithProfile(created.id)).rejects.toThrow('falha ao apagar a usuária');
    remove.mockRestore();

    expect(await app.db.query(USER_UID).findOne({ where: { id: created.id } })).not.toBeNull();
    expect(await app.db.query(CLIENTE_UID).findOne({ where: { id: cliente.id } })).not.toBeNull();
    const kept = await app.db.query(ORDER_UID).findOne({ where: { id: order.id }, populate: ['cliente'] });
    expect(kept.cliente.id).toBe(cliente.id);
  });
});

describe('StrapiCustomerProfiles', () => {
  const PROFILE = {
    fullName: 'Ana Souza',
    phone: '11988887777',
    cpf: '52998224725',
    shippingAddress: {
      zipcode: '01001000',
      street: 'Praça da Sé',
      number: '100',
      complement: 'Apto 4',
      neighborhood: 'Sé',
      city: 'São Paulo',
      state: 'SP',
    },
  };

  const clientesOf = (userId: number) => app.db.query(CLIENTE_UID).findMany({ where: { user: { id: userId } } });

  it('CONTA-01: cria a cliente com o nome, vinculada à usuária', async () => {
    const { id } = await createUser();

    await profiles.createForUser(id, 'Ana Souza');

    const rows = await clientesOf(id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ fullName: 'Ana Souza', isActive: true });
    await expect(profiles.get(id)).resolves.toEqual({ fullName: 'Ana Souza', phone: '', cpf: '', shippingAddress: null });
  });

  it('CONTA-39: grava nome, telefone, CPF e endereço no formato do design e lê de volta', async () => {
    const { id } = await createUser();
    await profiles.createForUser(id, 'Ana');

    await profiles.save(id, PROFILE);

    const [row] = await clientesOf(id);
    expect(row).toMatchObject({ fullName: 'Ana Souza', phone: '11988887777', cpf: '52998224725' });
    expect(row.defaultShippingAddress).toEqual(PROFILE.shippingAddress);
    await expect(profiles.get(id)).resolves.toEqual(PROFILE);
  });

  it('CONTA-41: CPF de outra cliente → CpfTakenError sem gravar', async () => {
    const owner = await createUser();
    const other = await createUser();
    await profiles.createForUser(owner.id, 'Dona do CPF');
    await profiles.save(owner.id, { ...PROFILE, cpf: '11144477735' });
    await profiles.createForUser(other.id, 'Bia');

    await expect(profiles.save(other.id, { ...PROFILE, fullName: 'Bia Lima', cpf: '11144477735' })).rejects.toBeInstanceOf(CpfTakenError);

    await expect(profiles.get(other.id)).resolves.toEqual({ fullName: 'Bia', phone: '', cpf: '', shippingAddress: null });
  });

  it('o próprio CPF salvo pode ser gravado de novo', async () => {
    const { id } = await createUser();
    await profiles.save(id, { ...PROFILE, cpf: '39053344705' });

    await profiles.save(id, { ...PROFILE, cpf: '39053344705', phone: '1133334444' });

    await expect(profiles.get(id)).resolves.toMatchObject({ cpf: '39053344705', phone: '1133334444' });
  });

  it('get cria a cliente vazia quando falta, uma vez só', async () => {
    const { id } = await createUser();

    await expect(profiles.get(id)).resolves.toEqual({ fullName: '', phone: '', cpf: '', shippingAddress: null });
    await profiles.get(id);

    expect(await clientesOf(id)).toHaveLength(1);
  });
});

describe('StrapiCustomerOrders', () => {
  const DETAIL_KEYS = [
    'orderNumber',
    'createdAt',
    'status',
    'total',
    'paymentMethod',
    'items',
    'subtotal',
    'couponCode',
    'couponDiscount',
    'pixDiscount',
    'shippingTotal',
    'addressLines',
    'shippingService',
    'shippingCarrier',
    'shippingDeadline',
    'trackingCode',
  ].sort();

  async function accountWithCliente() {
    const user = await createUser();
    const cliente = await app.db.query(CLIENTE_UID).create({ data: { user: user.id, fullName: 'Conta' } });
    return { owner: { userId: user.id, email: user.email }, clienteId: cliente.id as number };
  }

  async function seedOrder(data: { customerEmail: string; createdAt: string; clienteId?: number; extra?: Record<string, unknown> }) {
    const order = await seedAdminOrder(app, { customerEmail: data.customerEmail, createdAt: new Date(data.createdAt), ...data.extra });
    if (data.clienteId) await app.db.query(ORDER_UID).update({ where: { id: order.id }, data: { cliente: data.clienteId } });
    return order;
  }

  it('CONTA-27: lista o pedido vinculado e o de convidada com o mesmo e-mail em outra caixa, do mais recente ao mais antigo', async () => {
    const { owner, clienteId } = await accountWithCliente();
    const other = await accountWithCliente();
    const linked = await seedOrder({ customerEmail: 'qualquer@cliente.test', createdAt: '2026-12-10T10:00:00Z', clienteId });
    const guest = await seedOrder({ customerEmail: owner.email.toUpperCase(), createdAt: '2026-12-11T10:00:00Z' });
    await seedOrder({ customerEmail: `outra-${owner.email}`, createdAt: '2026-12-12T10:00:00Z' });
    await seedOrder({ customerEmail: owner.email, createdAt: '2026-12-13T10:00:00Z', clienteId: other.clienteId });

    const result = await customerOrders.list(owner, 1, 10);

    expect(result.total).toBe(2);
    expect(result.rows).toEqual([
      { orderNumber: guest.orderNumber, createdAt: '2026-12-11T10:00:00.000Z', status: 'paid', total: Number(guest.total) },
      { orderNumber: linked.orderNumber, createdAt: '2026-12-10T10:00:00.000Z', status: 'paid', total: Number(linked.total) },
    ]);
    expect((await customerOrders.list(other.owner, 1, 10)).rows.map((row) => row.orderNumber)).toHaveLength(1);
  });

  it('CONTA-27: pagina com offset e limite e conta o total com o mesmo filtro', async () => {
    const { owner, clienteId } = await accountWithCliente();
    const days = ['01', '02', '03'];
    const created = [];
    for (const day of days) created.push(await seedOrder({ customerEmail: owner.email, createdAt: `2026-11-${day}T10:00:00Z`, clienteId }));

    const first = await customerOrders.list(owner, 1, 2);
    const second = await customerOrders.list(owner, 2, 2);

    expect(first.rows.map((row) => row.orderNumber)).toEqual([created[2].orderNumber, created[1].orderNumber]);
    expect(second.rows.map((row) => row.orderNumber)).toEqual([created[0].orderNumber]);
    expect(first.total).toBe(3);
    expect(second.total).toBe(3);
  });

  it('CONTA-30 e CONTA-32: detalhe pelo número só com as chaves permitidas', async () => {
    const { owner, clienteId } = await accountWithCliente();
    const order = await seedOrder({
      customerEmail: owner.email,
      createdAt: '2026-12-20T10:00:00Z',
      clienteId,
      extra: { shipping_tracking_code: 'BR123456789BR', notes: 'nota interna', needsReview: true, metadata: { interno: true } },
    });

    const detail = await customerOrders.findByNumber(owner, order.orderNumber);

    expect(Object.keys(detail!).sort()).toEqual(DETAIL_KEYS);
    expect(detail).toEqual({
      orderNumber: order.orderNumber,
      createdAt: '2026-12-20T10:00:00.000Z',
      status: 'paid',
      total: 186,
      paymentMethod: 'pix',
      items: [{ productName: 'Anel Lua', variantDescription: 'Prata / 16', quantity: 2, lineTotal: 200 }],
      subtotal: 200,
      couponCode: 'BEMVINDA',
      couponDiscount: 20,
      pixDiscount: 9,
      shippingTotal: 15,
      addressLines: expect.arrayContaining([expect.stringContaining('Rua A')]),
      shippingService: 'PAC',
      shippingCarrier: 'Correios',
      shippingDeadline: 5,
      trackingCode: 'BR123456789BR',
    });
    const serialized = JSON.stringify(detail);
    for (const secret of [order.publicToken, order.paymentCheckoutId, 'nota interna', '12345678909', '11999999999']) {
      expect(serialized).not.toContain(secret);
    }
  });

  it('CONTA-31: pedido de outra conta ou inexistente → null', async () => {
    const { owner } = await accountWithCliente();
    const other = await accountWithCliente();
    const foreign = await seedOrder({ customerEmail: owner.email, createdAt: '2026-12-21T10:00:00Z', clienteId: other.clienteId });
    const foreignGuest = await seedOrder({ customerEmail: `outra-${owner.email}`, createdAt: '2026-12-21T10:00:00Z' });

    await expect(customerOrders.findByNumber(owner, foreign.orderNumber)).resolves.toBeNull();
    await expect(customerOrders.findByNumber(owner, foreignGuest.orderNumber)).resolves.toBeNull();
    await expect(customerOrders.findByNumber(owner, 'PED-NAO-EXISTE')).resolves.toBeNull();
  });
});
