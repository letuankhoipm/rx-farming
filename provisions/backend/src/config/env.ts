import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  /** Postgres connection string; on Neon, the pooled one. */
  DATABASE_URL: z.string().min(1),
  /** Signs session cookies. At least 32 characters, for example `openssl rand -base64 32`. */
  AUTH_SECRET: z.string().min(32),
  /** The public address of the game (the Vercel site). Cookies belong to it and requests must come from it. */
  APP_ORIGIN: z.url(),
});

export type Env = z.infer<typeof envSchema>;

/** Reads and checks the environment; throws one message that names every bad or missing variable. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}
