import { z } from 'zod';

/** An unset variable; `.env.example` leaves the optional ones empty. */
const optionalText = z.preprocess((value) => (value === '' ? undefined : value), z.string().min(1).optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  /** Postgres connection string; on Neon, the pooled one. */
  DATABASE_URL: z.string().min(1),
  /** Signs session cookies. At least 32 characters, for example `openssl rand -base64 32`. */
  AUTH_SECRET: z.string().min(32),
  /** The public address of the game (the Vercel site). Cookies belong to it and requests must come from it. */
  APP_ORIGIN: z.url(),
  /** OAuth client of "Sign in with Google" (RXF-020). Both or neither; required in production. */
  GOOGLE_CLIENT_ID: optionalText,
  GOOGLE_CLIENT_SECRET: optionalText,
}).superRefine((env, ctx) => {
  const hasId = env.GOOGLE_CLIENT_ID !== undefined;
  const hasSecret = env.GOOGLE_CLIENT_SECRET !== undefined;
  if (hasId !== hasSecret) {
    ctx.addIssue({ code: 'custom', path: [hasId ? 'GOOGLE_CLIENT_SECRET' : 'GOOGLE_CLIENT_ID'], message: 'Set both Google variables, or neither' });
  } else if (!hasId && env.NODE_ENV === 'production') {
    ctx.addIssue({ code: 'custom', path: ['GOOGLE_CLIENT_ID'], message: 'Required in production' });
  }
});

export type Env = z.infer<typeof envSchema>;

/** Reads and checks the environment; throws one message that names every bad or missing variable. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}
