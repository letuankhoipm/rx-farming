import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import type { Database } from '../db/database.js';
import { authSchema } from '../db/schema.js';
import { googleProvider, type GoogleOptions } from './google.js';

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
  /** "Sign in with Google" (RXF-020); off when absent. */
  google?: GoogleOptions;
}

/** The routes that start a Google sign-in or link; they must come from the game's own page. */
const OAUTH_START_PATHS = new Set(['/sign-in/social', '/link-social']);

/** Where every failed OAuth sign-in or link lands, with `?error=<code>`: the login screen reads it. */
export const OAUTH_ERROR_PATH = '/auth/login';

/**
 * Email and password accounts with a session cookie (httpOnly; `Secure` when the origin is https). A session lasts 30
 * days without use and is renewed at most once a day. Sign-in and sign-up are limited to 10 a minute per IP.
 *
 * With `google`, Google accounts too (RXF-020). Linking stays verified only: Google is not a trusted provider, so a
 * Google sign-in joins an existing account only when Google says the email is verified and Better Auth's
 * `requireLocalEmailVerified` (on by default) finds the local email verified too; email accounts never are, so they
 * link by hand (`/link-social`, same email) while signed in.
 */
export function createAuth(options: AuthOptions) {
  return betterAuth({
    secret: options.secret,
    baseURL: options.origin,
    basePath: '/api/auth',
    trustedOrigins: [options.origin],
    database: drizzleAdapter(options.db, { provider: 'pg', schema: authSchema }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128, autoSignIn: true },
    socialProviders: options.google ? { google: googleProvider(options.google) } : {},
    account: {
      accountLinking: { enabled: true, trustedProviders: [], allowDifferentEmails: false, updateUserInfoOnLink: false },
      encryptOAuthTokens: true,
    },
    onAPIError: { errorURL: `${options.origin}${OAUTH_ERROR_PATH}` },
    hooks: {
      // Better Auth checks the origin of cookieless requests only on the email routes; the Google start sends no
      // cookie before the first sign-in, so it is checked here as well.
      before: createAuthMiddleware(async (ctx) => {
        if (!OAUTH_START_PATHS.has(ctx.path)) return;
        if (ctx.headers?.get('origin') !== options.origin) throw new APIError('FORBIDDEN', { code: 'INVALID_ORIGIN', message: 'Invalid origin' });
      }),
    },
    session: { expiresIn: 30 * DAY_S, updateAge: DAY_S },
    rateLimit: {
      enabled: options.rateLimit,
      storage: 'memory',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        '/sign-up/email': { window: 60, max: 10 },
        '/sign-in/social': { window: 60, max: 10 },
        '/link-social': { window: 60, max: 10 },
      },
    },
    // Better Auth skips the origin check when NODE_ENV is `test`; keep it on so tests check what production does.
    advanced: { disableOriginCheck: false },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
