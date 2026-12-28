import { beforeEach, describe, expect, it } from 'vitest';
import { DeleteAccount } from './delete-account';
import { WrongPasswordError } from './errors';
import { FakeCustomerProfiles, FakeLogger, FakeUserAccounts, type FakeOrderRecord } from './testing/fakes';

let profiles: FakeCustomerProfiles;
let orders: FakeOrderRecord[];
let users: FakeUserAccounts;
let logger: FakeLogger;
let userId: number;

const remove = (password: unknown) => new DeleteAccount({ users, logger }).execute({ userId, password });

beforeEach(async () => {
  profiles = new FakeCustomerProfiles();
  orders = [];
  users = new FakeUserAccounts({ profiles, orders });
  logger = new FakeLogger();
  userId = users.add({ email: 'ana@cliente.test', password: 'senha-atual-1' }).id;
  await profiles.createForUser(userId, 'Ana Souza');
  orders.push({ userId, customerEmail: 'ana@cliente.test', row: { orderNumber: 'PED-1' } });
});

describe('CONTA-47 e CONTA-57: senha certa', () => {
  it('apaga a conta e o cliente e registra o log da exclusão', async () => {
    await expect(remove('senha-atual-1')).resolves.toBeUndefined();

    expect(users.deleted).toEqual([userId]);
    expect(users.get(userId)).toBeUndefined();
    expect(profiles.profiles.has(userId)).toBe(false);
    expect(logger.infos).toEqual([`[conta] conta ${userId} excluída`]);
  });

  it('CONTA-54: o log não tem e-mail nem senha', async () => {
    await remove('senha-atual-1');

    expect(logger.allText()).not.toContain('ana@cliente.test');
    expect(logger.allText()).not.toContain('senha-atual-1');
  });
});

describe('CONTA-48: pedidos da conta excluída', () => {
  it('continuam existindo, sem vínculo com a conta', async () => {
    await remove('senha-atual-1');

    expect(orders).toEqual([{ userId: null, customerEmail: 'ana@cliente.test', row: { orderNumber: 'PED-1' } }]);
  });
});

describe('CONTA-49: senha errada', () => {
  it('recusa com WrongPassword sem apagar nada', async () => {
    for (const password of ['senha-errada-1', '', undefined]) {
      await expect(remove(password)).rejects.toBeInstanceOf(WrongPasswordError);
    }

    expect(users.deleted).toEqual([]);
    expect(users.get(userId)).toBeDefined();
    expect(profiles.profiles.get(userId)?.fullName).toBe('Ana Souza');
    expect(orders[0].userId).toBe(userId);
    expect(logger.infos).toEqual([]);
  });
});
