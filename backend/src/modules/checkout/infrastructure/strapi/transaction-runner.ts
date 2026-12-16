import type { Core } from '@strapi/strapi';
import type { TransactionRunner, Tx } from '../../application/ports';

export class StrapiTransactionRunner implements TransactionRunner {
  constructor(private readonly strapi: Core.Strapi) {}

  async run<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    let result!: T;
    await this.strapi.db.transaction(async ({ trx }) => {
      result = await work(trx as unknown as Tx);
    });
    return result;
  }
}
