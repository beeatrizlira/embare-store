import { Client } from 'pg';
import { testEnv } from './env';

function createClient() {
  return new Client({
    host: testEnv.DATABASE_HOST,
    port: Number(testEnv.DATABASE_PORT),
    database: testEnv.DATABASE_NAME,
    user: testEnv.DATABASE_USERNAME,
    password: testEnv.DATABASE_PASSWORD,
  });
}

export async function assertDatabaseReachable() {
  const client = createClient();
  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      'Postgres de teste indisponivel. Rode: docker compose -f docker-compose.test.yml up -d',
      { cause: error },
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function resetDatabase() {
  const client = createClient();
  await client.connect();
  try {
    await client.query('DROP SCHEMA IF EXISTS public CASCADE');
    await client.query('CREATE SCHEMA public');
  } finally {
    await client.end();
  }
}
