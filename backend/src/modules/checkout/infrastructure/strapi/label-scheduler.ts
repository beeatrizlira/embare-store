import type { Core } from '@strapi/strapi';
import type { LabelScheduler } from '../../application/ports';

export class StrapiLabelScheduler implements LabelScheduler {
  constructor(private readonly strapi: Core.Strapi) {}

  schedule(orderId: number): void {
    const shipping = this.strapi.service('api::shipping.shipping' as any) as unknown as {
      createLabelForOrder(orderId: number): Promise<unknown>;
    };
    setImmediate(() => {
      shipping
        .createLabelForOrder(orderId)
        .catch((error: unknown) =>
          this.strapi.log.error(`[melhorenvio] falha ao gerar etiqueta do pedido ${orderId}`, error),
        );
    });
  }
}
