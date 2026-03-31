import { errors } from '@strapi/utils';

const { ApplicationError } = errors;

function normalizeCode(code: unknown): string {
  if (typeof code !== 'string') return '';
  return code.trim().toUpperCase();
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function extractId(where: any): number | null {
  const id = where?.id;
  const parsed = Number(id);
  return Number.isFinite(parsed) ? parsed : null;
}

async function getCurrentCoupon(where: any) {
  const whereClause = where?.id
    ? { id: where.id }
    : where?.documentId
      ? { documentId: where.documentId }
      : null;

  if (!whereClause) return null;

  return strapi.db.query('api::cupom.cupom').findOne({
    where: whereClause,
    select: [
      'id',
      'code',
      'discountType',
      'discountValue',
      'minSubtotal',
      'maxDiscount',
      'usageLimit',
      'usageCount',
      'startsAt',
      'expiresAt',
      'isActive',
    ],
  });
}

async function ensureUniqueCode(code: string, excludeId?: number) {
  const where: any = { code: { $eqi: code } };
  if (excludeId) where.id = { $ne: excludeId };

  const existing = await strapi.db.query('api::cupom.cupom').findOne({
    where,
    select: ['id'],
  });

  if (existing) {
    throw new ApplicationError(`O cupom "${code}" ja existe.`);
  }
}

async function validateAndNormalize(event: any, isUpdate = false) {
  const { data, where } = event.params;
  const current = isUpdate ? await getCurrentCoupon(where) : null;

  const currentId = current?.id ?? extractId(where) ?? undefined;

  const code = normalizeCode(data.code ?? current?.code);
  if (!code) {
    throw new ApplicationError('O codigo do cupom e obrigatorio.');
  }

  const discountType = data.discountType ?? current?.discountType;
  const discountValue = toNullableNumber(
    data.discountValue ?? current?.discountValue,
  );
  const minSubtotal = toNullableNumber(data.minSubtotal ?? current?.minSubtotal);
  const maxDiscount = toNullableNumber(data.maxDiscount ?? current?.maxDiscount);
  const usageLimit = toNullableNumber(data.usageLimit ?? current?.usageLimit);
  const usageCount = toNullableNumber(data.usageCount ?? current?.usageCount);
  const startsAt = data.startsAt ?? current?.startsAt;
  const expiresAt = data.expiresAt ?? current?.expiresAt;

  await ensureUniqueCode(code, currentId);
  data.code = code;

  if (discountType !== 'percentage' && discountType !== 'fixed') {
    throw new ApplicationError('Tipo de desconto invalido.');
  }

  if (discountValue === null || discountValue <= 0) {
    throw new ApplicationError('O valor do desconto deve ser maior que zero.');
  }

  if (discountType === 'percentage' && discountValue > 100) {
    throw new ApplicationError(
      'Desconto percentual deve estar entre 0 e 100.',
    );
  }

  if (minSubtotal !== null && minSubtotal < 0) {
    throw new ApplicationError('Subtotal minimo nao pode ser negativo.');
  }

  if (maxDiscount !== null && maxDiscount <= 0) {
    throw new ApplicationError('Teto de desconto deve ser maior que zero.');
  }

  if (usageLimit !== null && usageLimit < 1) {
    throw new ApplicationError('Limite de uso deve ser no minimo 1.');
  }

  if (usageCount !== null && usageCount < 0) {
    throw new ApplicationError('Contador de uso nao pode ser negativo.');
  }

  if (
    usageLimit !== null &&
    usageCount !== null &&
    usageCount > usageLimit
  ) {
    throw new ApplicationError(
      'Contador de uso nao pode ser maior que o limite de uso.',
    );
  }

  if (startsAt && expiresAt) {
    const startsAtDate = new Date(startsAt);
    const expiresAtDate = new Date(expiresAt);
    if (startsAtDate >= expiresAtDate) {
      throw new ApplicationError('A data de expiracao deve ser apos o inicio.');
    }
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
