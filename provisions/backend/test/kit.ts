import { PGlite } from '@electric-sql/pglite';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from 'fastify';
import { createApp } from '../src/app.factory.js';
import { createAuth } from '../src/auth/auth.js';
import type { GoogleOptions } from '../src/auth/google.js';
import { type Database, MIGRATIONS_FOLDER } from '../src/db/database.js';
import { schema } from '../src/db/schema.js';

export const ORIGIN = 'http://localhost:4200';

export interface TestApp {
  app: NestFastifyApplication;
  fastify: FastifyInstance;
  db: Database;
  close(): Promise<void>;
}

/** The real app on an in-memory Postgres (PGlite) with the real migrations. No Docker, no network. */
export async function startTestApp(options: { rateLimit?: boolean; google?: GoogleOptions } = {}): Promise<TestApp> {
  const pglite = new PGlite();
  const db = drizzle(pglite, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  const typed = db as unknown as Database;
  const auth = createAuth({
    db: typed,
    secret: 'test-secret-'.padEnd(40, 'x'),
    origin: ORIGIN,
    rateLimit: options.rateLimit ?? false,
    google: options.google,
  });
  const app = await createApp({ db: typed, auth, logRequests: false });
  const fastify = app.getHttpAdapter().getInstance();
  await fastify.ready();
  return {
    app,
    fastify,
    db: typed,
    close: async () => {
      await app.close();
      await pglite.close();
    },
  };
}

/** The cookie header to send back, from every `set-cookie` of a response. */
export function cookieOf(response: LightMyRequestResponse): string {
  const raw = response.headers['set-cookie'];
  const list = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  return list.map((cookie) => cookie.split(';')[0]).join('; ');
}

export interface Player {
  cookie: string;
  id: string;
}

let playerCount = 0;

/** Registers a new player and returns their session cookie. */
export async function signUp(fastify: FastifyInstance, overrides: Partial<{ email: string; password: string; name: string }> = {}): Promise<Player> {
  playerCount += 1;
  const response = await post(fastify, '/api/auth/sign-up/email', {
    email: overrides.email ?? `farmer${playerCount}@example.test`,
    password: overrides.password ?? 'correct horse',
    name: overrides.name ?? `Farmer ${playerCount}`,
  });
  if (response.statusCode !== 200) throw new Error(`sign-up failed: ${response.statusCode} ${response.body}`);
  return { cookie: cookieOf(response), id: (response.json() as { user: { id: string } }).user.id };
}

export function post(fastify: FastifyInstance, url: string, payload: unknown, headers: InjectOptions['headers'] = {}) {
  return fastify.inject({ method: 'POST', url, payload: payload as InjectOptions['payload'], headers: { origin: ORIGIN, ...headers } });
}

/** A valid save of the given planting version. */
export function sampleSave(version = 4, extra: Record<string, unknown> = {}) {
  return { farm: { version, plots: [], ...extra }, shop: { silver: 1250, gold: 12, items: { carrot_seed: 5 } } };
}
