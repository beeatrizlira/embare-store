import { errors } from '@strapi/utils';

const { ApplicationError } = errors;

function extractUserId(field: any): number | null {
  if (!field) return null;

  const id =
    field?.id ?? field?.connect?.[0]?.id ?? field?.set?.[0]?.id ?? field;

  const parsed = Number(id);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeCpf(cpf: unknown): string {
  if (typeof cpf !== 'string') return '';
  return cpf.replace(/\D/g, '');
}

async function getCurrentCliente(where: any) {
  const whereClause = where?.id
    ? { id: where.id }
    : where?.documentId
      ? { documentId: where.documentId }
      : null;

  if (!whereClause) return null;

  return strapi.db.query('api::cliente.cliente').findOne({
    where: whereClause,
    select: ['id', 'cpf'],
    populate: ['user'],
  });
}

async function ensureUniqueUser(userId: number, excludeId?: number) {
  const where: any = { user: { id: userId } };
  if (excludeId) where.id = { $ne: excludeId };

  const existing = await strapi.db.query('api::cliente.cliente').findOne({
    where,
    select: ['id'],
  });

  if (existing) {
    throw new ApplicationError('Este usuario ja possui cadastro de cliente.');
  }
}

async function ensureUniqueCpf(cpf: string, excludeId?: number) {
  const where: any = { cpf };
  if (excludeId) where.id = { $ne: excludeId };

  const existing = await strapi.db.query('api::cliente.cliente').findOne({
    where,
    select: ['id'],
  });

  if (existing) {
    throw new ApplicationError('CPF ja cadastrado.');
  }
}

async function validateAndNormalize(event: any, isUpdate = false) {
  const { data, where } = event.params;
  const current = isUpdate ? await getCurrentCliente(where) : null;

  const userId = extractUserId(data.user) ?? current?.user?.id ?? null;
  if (!userId) {
    throw new ApplicationError('Cliente precisa estar vinculado a um usuario.');
  }

  await ensureUniqueUser(userId, current?.id);

  const rawCpf = data.cpf ?? current?.cpf;
  if (rawCpf !== undefined && rawCpf !== null && String(rawCpf).trim() !== '') {
    const cpf = normalizeCpf(rawCpf);
    if (cpf.length !== 11) {
      throw new ApplicationError('CPF invalido. Informe 11 digitos.');
    }

    data.cpf = cpf;
    await ensureUniqueCpf(cpf, current?.id);
  }
}

export default {
  async beforeCreate(event: any) {
    await validateAndNormalize(event, false);
  },
  async beforeUpdate(event: any) {
    await validateAndNormalize(event, true);
  },
};
