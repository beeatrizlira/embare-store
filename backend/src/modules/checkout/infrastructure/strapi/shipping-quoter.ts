import type { Core } from '@strapi/strapi';
import type { CartItem } from '../../../../utils/cart';
import { Money } from '../../domain/money';
import type { ShippingQuote, ShippingQuoter } from '../../application/ports';

interface ShippingOption {
  id: number;
  name: string;
  carrier: string;
  price: number;
  deadline: number;
}

export class StrapiShippingQuoter implements ShippingQuoter {
  constructor(private readonly strapi: Core.Strapi) {}

  async quote(zipcode: string, items: CartItem[], serviceId: number | null): Promise<ShippingQuote> {
    const service = this.strapi.service('api::shipping.shipping' as any) as unknown as {
      findOption(params: { zipcode: string; orderItems: CartItem[]; serviceId: number | null }): Promise<ShippingOption>;
    };
    const option = await service.findOption({ zipcode, orderItems: items, serviceId });

    return {
      serviceId: option.id,
      name: option.name,
      carrier: option.carrier,
      price: Money.fromReais(Number(option.price)),
      deadline: option.deadline,
    };
  }
}
