import { createRequire } from 'node:module';
import path from 'node:path';
import type { Core } from '@strapi/strapi';
import { resetDatabase } from './database';

const { createStrapi } = createRequire(__filename)('@strapi/strapi');

const backendDir = path.resolve(__dirname, '../../..');

type ListenerSnapshot = Array<[string | symbol, Function[]]>;

let runnerListeners: ListenerSnapshot = [];

function snapshotProcessListeners(): ListenerSnapshot {
  return process.eventNames().map((event) => [event, process.rawListeners(event)]);
}

function restoreProcessListeners(snapshot: ListenerSnapshot) {
  for (const [event, listeners] of snapshot) {
    const current = process.rawListeners(event);
    for (const listener of listeners) {
      if (!current.includes(listener)) process.on(event, listener as (...args: unknown[]) => void);
    }
  }
}

export async function startStrapi(): Promise<Core.Strapi> {
  await resetDatabase();
  runnerListeners = snapshotProcessListeners();
  return createStrapi({ appDir: backendDir, distDir: path.join(backendDir, 'dist') }).start();
}

async function waitForIdlePool(app: Core.Strapi, timeoutMs = 3000) {
  const pool = (app.db.connection as any).client?.pool;
  if (!pool) return;
  const started = Date.now();
  while (pool.numUsed() + pool.numPendingAcquires() > 0 && Date.now() - started < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

// Strapi.destroy() chama process.removeAllListeners(), o que derruba o canal IPC do worker do Vitest.
export async function stopStrapi(app: Core.Strapi | undefined) {
  if (!app) return;
  await waitForIdlePool(app);
  await app.destroy();
  restoreProcessListeners(runnerListeners);
}
