import { afterAll, beforeAll, beforeEach } from 'vitest';
import { createStripeFake } from '../support/stripe-fake';

export const stripeFake = createStripeFake();

beforeAll(async () => {
  await stripeFake.start();
});

beforeEach(() => {
  stripeFake.reset();
});

afterAll(async () => {
  await stripeFake.stop();
});
