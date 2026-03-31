/**
 * cupom service
 */

import { factories } from '@strapi/strapi';

type CouponEntity = {
  id: number;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number | string;
  minSubtotal?: number | string | null;
  maxDiscount?: number | string | null;
  usageLimit?: number | null;
  usageCount?: number | null;
  firstOrderOnly?: boolean;
  startsAt?: string | null;
  expiresAt?: string | null;
  isActive?: boolean;
};

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeCode(code: unknown): string {
  if (typeof code !== 'string') return '';
  return code.trim().toUpperCase();
}

function normalizeEmail(email: unknown): string {
  if (typeof email !== 'string') return '';
  return email.trim().toLowerCase();
}

function normalizeId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function buildInvalid(message: string) {
  return {
    valid: false,
    message,
    code: null,
    discountAmount: 0,
    total: null,
  };
}

function validateCouponBusinessRules(coupon: CouponEntity, subtotal: number) {
  if (coupon.isActive === false) {
    return 'Cupom inativo.';
  }

  const now = new Date();
  if (coupon.startsAt && new Date(coupon.startsAt) > now) {
    return 'Cupom ainda nao comecou.';
  }

  if (coupon.expiresAt && new Date(coupon.expiresAt) < now) {
    return 'Cupom expirado.';
  }

  const usageLimit = coupon.usageLimit ?? null;
  const usageCount = coupon.usageCount ?? 0;

  if (usageLimit !== null && usageCount >= usageLimit) {
    return 'Limite de uso deste cupom foi atingido.';
  }

  const minSubtotal = toNumber(coupon.minSubtotal ?? 0);
  if (subtotal < minSubtotal) {
    return `Subtotal minimo para este cupom: R$ ${minSubtotal.toFixed(2)}.`;
  }

  return null;
}

function calculateDiscount(coupon: CouponEntity, subtotal: number) {
  const discountValue = toNumber(coupon.discountValue);
  let discountAmount =
    coupon.discountType === 'percentage'
      ? (subtotal * discountValue) / 100
      : discountValue;

  const maxDiscount = coupon.maxDiscount ?? null;
  if (maxDiscount !== null) {
    discountAmount = Math.min(discountAmount, toNumber(maxDiscount));
  }

  discountAmount = Math.min(discountAmount, subtotal);
  discountAmount = roundCurrency(discountAmount);

  const total = roundCurrency(Math.max(subtotal - discountAmount, 0));

  return {
    discountType: coupon.discountType,
    discountValue,
    discountAmount,
    total,
  };
}

export default factories.createCoreService(
  'api::cupom.cupom',
  ({ strapi }) => ({
    async getPaidOrdersCountByCustomer(
      customerEmail: string,
      userId: number | null,
    ): Promise<number> {
      const paidStatuses = ['paid', 'partially_refunded', 'refunded'];

      if (userId) {
        const cliente = await strapi.db.query('api::cliente.cliente').findOne({
          where: { user: { id: userId } },
          select: ['id'],
        });

        if (cliente?.id) {
          return strapi.db.query('api::pedido.pedido').count({
            where: {
              cliente: { id: cliente.id },
              paymentStatus: { $in: paidStatuses },
            },
          });
        }
      }

      if (customerEmail) {
        return strapi.db.query('api::pedido.pedido').count({
          where: {
            customerEmail: { $eqi: customerEmail },
            paymentStatus: { $in: paidStatuses },
          },
        });
      }

      return 0;
    },

    async validateForSubtotal(
      codeInput: unknown,
      subtotalInput: unknown,
      customerEmailInput?: unknown,
      userIdInput?: unknown,
    ) {
      const code = normalizeCode(codeInput);
      const subtotal = toNumber(subtotalInput);
      const customerEmail = normalizeEmail(customerEmailInput);
      const userId = normalizeId(userIdInput);

      if (!code) {
        return buildInvalid('Informe o codigo do cupom.');
      }

      if (subtotal <= 0) {
        return buildInvalid('Subtotal invalido.');
      }

      const coupon = (await strapi.db.query('api::cupom.cupom').findOne({
        where: { code: { $eqi: code } },
        select: [
          'id',
          'code',
          'discountType',
          'discountValue',
          'minSubtotal',
          'maxDiscount',
          'usageLimit',
          'usageCount',
          'firstOrderOnly',
          'startsAt',
          'expiresAt',
          'isActive',
        ],
      })) as CouponEntity | null;

      if (!coupon) {
        return buildInvalid('Cupom nao encontrado.');
      }

      const validationError = validateCouponBusinessRules(coupon, subtotal);
      if (validationError) {
        return buildInvalid(validationError);
      }

      if (coupon.firstOrderOnly) {
        if (!customerEmail && !userId) {
          return buildInvalid(
            'Este cupom e valido apenas no primeiro pedido. Informe o email ou faca login.',
          );
        }

        const paidOrdersCount = await this.getPaidOrdersCountByCustomer(
          customerEmail,
          userId,
        );

        if (paidOrdersCount > 0) {
          return buildInvalid(
            'Cupom valido apenas para clientes no primeiro pedido.',
          );
        }
      }

      const pricing = calculateDiscount(coupon, subtotal);

      return {
        valid: true,
        message: 'Cupom valido.',
        couponId: coupon.id,
        code: coupon.code,
        firstOrderOnly: Boolean(coupon.firstOrderOnly),
        subtotal: roundCurrency(subtotal),
        ...pricing,
      };
    },
  }),
);
