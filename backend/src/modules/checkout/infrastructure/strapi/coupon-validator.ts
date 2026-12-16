import type { Core } from '@strapi/strapi';
import { InvalidCheckoutInputError } from '../../domain/errors';
import { Money } from '../../domain/money';
import type { AppliedCoupon, CouponValidator, CustomerRef } from '../../application/ports';

interface CouponValidation {
  valid: boolean;
  message?: string;
  couponId?: unknown;
  code?: unknown;
  discountAmount?: unknown;
}

export class StrapiCouponValidator implements CouponValidator {
  constructor(private readonly strapi: Core.Strapi) {}

  async validate(code: string, subtotal: Money, customer: CustomerRef): Promise<AppliedCoupon> {
    const service = this.strapi.service('api::cupom.cupom' as any) as unknown as {
      validateForSubtotal(code: string, subtotal: number, email: string, userId: number | null): Promise<CouponValidation>;
    };
    const result = await service.validateForSubtotal(code, subtotal.toReais(), customer.email, customer.userId);

    if (!result?.valid) throw new InvalidCheckoutInputError(result?.message ?? 'Cupom invalido.');

    return {
      couponId: Number(result.couponId),
      code: typeof result.code === 'string' && result.code.trim() ? result.code.trim().toUpperCase() : code,
      discount: Money.fromReais(Number(result.discountAmount) || 0),
    };
  }
}
