import { defineConfig } from 'vitest/config';
import { testEnv } from './tests/integration/setup/env';

export default defineConfig({
  test: {
    include: ['tests/integration/**/*.int.test.ts'],
    environment: 'node',
    globalSetup: ['tests/integration/setup/global-setup.ts'],
    setupFiles: [
      'tests/integration/setup/melhor-envio.ts',
      'tests/integration/setup/stripe.ts',
      'tests/integration/setup/asaas.ts',
    ],
    // Cada arquivo sobe o proprio Strapi dentro do worker, um arquivo por vez, para que stubs de fetch (Melhor Envio) alcancem o servidor.
    pool: 'forks',
    fileParallelism: false,
    env: testEnv,
    testTimeout: 30_000,
    hookTimeout: 180_000,
  },
});
