import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { schema } from './schema.js';

/** Any Drizzle Postgres database with our schema: node-postgres in production, PGlite in tests. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Injection token of the `Database`. */
export const DATABASE = Symbol('DATABASE');

/** Where the SQL migrations are, from `src/db` and from `dist/db` alike. */
export const MIGRATIONS_FOLDER = new URL('../../drizzle', import.meta.url).pathname;

export interface PostgresConnection {
  db: Database;
  close(): Promise<void>;
}

export function connectPostgres(url: string): PostgresConnection {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}
