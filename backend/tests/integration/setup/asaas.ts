import { beforeEach } from 'vitest';
import { installAsaasStub } from '../support/asaas-stub';

export const asaas = installAsaasStub();

beforeEach(() => {
  asaas.reset();
});
