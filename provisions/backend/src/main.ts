import { createApp } from './app.factory.js';
import { createAuth } from './auth/auth.js';
import { loadEnv } from './config/env.js';
import { connectPostgres } from './db/database.js';

const env = loadEnv();
const connection = connectPostgres(env.DATABASE_URL);
const auth = createAuth({
  db: connection.db,
  secret: env.AUTH_SECRET,
  origin: env.APP_ORIGIN,
  rateLimit: env.NODE_ENV === 'production',
  google:
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
      : undefined,
});
const app = await createApp({ db: connection.db, auth, logRequests: true });

process.once('SIGTERM', () => void app.close().finally(() => connection.close()));
process.once('SIGINT', () => void app.close().finally(() => connection.close()));

await app.listen({ port: env.PORT, host: '0.0.0.0' });
