import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Database } from '../db/database.js';
import { authSchema } from '../db/schema.js';

const DAY_S = 24 * 60 * 60;

/** Injection token of the Better Auth instance. */
export const AUTH = Symbol('AUTH');

export interface AuthOptions {
  db: Database;
  secret: string;
  /** The public address of the game; the API answers under `<origin>/api/auth`. */
  origin: string;
  /** Better Auth only limits requests in production unless told to; tests turn it on to check the limits. */
  rateLimit: boolean;
}

/**
 * Email and password accounts with a session cookie (httpOnly; `Secure` when the origin is https). A session lasts 30
 * days without use and is renewed at most once a day. Sign-in and sign-up are limited to 10 a minute per IP.
 */
export function createAuth(options: AuthOptions) {
  return betterAuth({
    secret: options.secret,
    baseURL: options.origin,
    basePath: '/api/auth',
    trustedOrigins: [options.origin],
    database: drizzleAdapter(options.db, { provider: 'pg', schema: authSchema }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128, autoSignIn: true },
    session: { expiresIn: 30 * DAY_S, updateAge: DAY_S },
    rateLimit: {
      enabled: options.rateLimit,
      storage: 'memory',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        '/sign-up/email': { window: 60, max: 10 },
      },
    },
    // Better Auth skips the origin check when NODE_ENV is `test`; keep it on so tests check what production does.
    advanced: { disableOriginCheck: false },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
