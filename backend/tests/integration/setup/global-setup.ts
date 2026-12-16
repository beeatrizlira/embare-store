import { readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { assertDatabaseReachable } from './database';
import { testEnv } from './env';

const { compileStrapi } = createRequire(__filename)('@strapi/strapi');

const backendDir = path.resolve(__dirname, '../../..');
const updaterFile = path.join(backendDir, '.strapi-updater.json');

export default async function setup() {
  await assertDatabaseReachable();
  Object.assign(process.env, testEnv);

  const updaterSnapshot = await readFile(updaterFile, 'utf8').catch(() => null);

  await rm(path.join(backendDir, 'dist'), { recursive: true, force: true });
  await compileStrapi({ appDir: backendDir });

  return async () => {
    if (updaterSnapshot !== null) await writeFile(updaterFile, updaterSnapshot);
  };
}
