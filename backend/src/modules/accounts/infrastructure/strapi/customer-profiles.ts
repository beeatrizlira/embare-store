import type { Core } from '@strapi/strapi';
import { CpfTakenError } from '../../application/errors';
import type { CustomerProfiles, StoredProfile } from '../../application/ports';
import type { CustomerProfile, ShippingAddress } from '../../domain/profile';

const CLIENTE_UID = 'api::cliente.cliente';
const CLIENTE_FIELDS = ['id', 'fullName', 'phone', 'cpf', 'defaultShippingAddress'];
const DUPLICATE_CPF_MESSAGE = 'CPF já cadastrado.';
const ADDRESS_KEYS = ['zipcode', 'street', 'number', 'complement', 'neighborhood', 'city', 'state'] as const;

type Row = Record<string, any>;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

function toAddress(raw: unknown): ShippingAddress | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Row;
  return Object.fromEntries(ADDRESS_KEYS.map((key) => [key, text(source[key])])) as unknown as ShippingAddress;
}

function toProfile(row: Row): StoredProfile {
  return {
    fullName: text(row.fullName),
    phone: text(row.phone),
    cpf: text(row.cpf),
    shippingAddress: toAddress(row.defaultShippingAddress),
  };
}

function isDuplicateCpf(error: unknown): boolean {
  return error instanceof Error && error.name === 'ApplicationError' && error.message === DUPLICATE_CPF_MESSAGE;
}

export class StrapiCustomerProfiles implements CustomerProfiles {
  constructor(private readonly strapi: Core.Strapi) {}

  private clientes() {
    return this.strapi.db.query(CLIENTE_UID as any);
  }

  private async findOrCreate(userId: number): Promise<Row> {
    const existing = await this.clientes().findOne({ where: { user: { id: userId } }, select: CLIENTE_FIELDS });
    if (existing) return existing;
    return this.clientes().create({ data: { user: userId, isActive: true }, select: CLIENTE_FIELDS });
  }

  async createForUser(userId: number, fullName: string): Promise<void> {
    await this.clientes().create({ data: { user: userId, fullName, isActive: true } });
  }

  async get(userId: number): Promise<StoredProfile> {
    return toProfile(await this.findOrCreate(userId));
  }

  async save(userId: number, profile: CustomerProfile): Promise<void> {
    const cliente = await this.findOrCreate(userId);
    try {
      await this.clientes().update({
        where: { id: cliente.id },
        data: {
          fullName: profile.fullName,
          phone: profile.phone,
          cpf: profile.cpf,
          defaultShippingAddress: profile.shippingAddress,
        },
      });
    } catch (error) {
      if (isDuplicateCpf(error)) throw new CpfTakenError();
      throw error;
    }
  }
}
