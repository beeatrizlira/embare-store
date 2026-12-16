import type { Core } from '@strapi/strapi';
import {
  applyOrderStock,
  registerCouponUsage,
  releaseCouponUsage,
  StockShortageError,
} from '../../../../api/pedido/utils/inventory';
import {
  InsufficientStockError,
  type CouponUsage,
  type Inventory,
  type OrderItemSnapshot,
  type Tx,
} from '../../application/ports';

export class StrapiInventory implements Inventory {
  constructor(private readonly strapi: Core.Strapi) {}

  async decrease(items: OrderItemSnapshot[], tx: Tx): Promise<void> {
    try {
      await applyOrderStock(this.strapi, tx, items, 'decrease');
    } catch (error) {
      if (error instanceof StockShortageError) throw new InsufficientStockError(error.message);
      throw error;
    }
  }

  async increase(items: OrderItemSnapshot[], tx: Tx): Promise<void> {
    await applyOrderStock(this.strapi, tx, items, 'increase');
  }
}

export class StrapiCouponUsage implements CouponUsage {
  constructor(private readonly strapi: Core.Strapi) {}

  register(couponId: number, tx: Tx): Promise<boolean> {
    return registerCouponUsage(this.strapi, tx, couponId);
  }

  release(couponId: number, tx: Tx): Promise<void> {
    return releaseCouponUsage(this.strapi, tx, couponId);
  }
}
