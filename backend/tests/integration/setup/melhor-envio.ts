import { beforeEach } from 'vitest';
import { installMelhorEnvioStub } from '../support/melhor-envio-stub';

export const melhorEnvio = installMelhorEnvioStub();

beforeEach(() => {
  melhorEnvio.reset();
});
