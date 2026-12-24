import 'reflect-metadata';
import helmet from '@fastify/helmet';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { MAX_SAVE_BYTES } from '@rxf/contracts';
import { AppModule, type AppDependencies } from './app.module.js';
import { registerAuthRoutes } from './auth/auth.routes.js';

export interface AppOptions extends AppDependencies {
  /** Fastify's JSON request log (method, URL, status, time; never headers or bodies). */
  logRequests: boolean;
}

/**
 * The whole API under `/api`, ready to listen: Nest's controllers plus Better Auth at `/api/auth/*`. The body limit is a
 * little above `MAX_SAVE_BYTES`, so the service, not Fastify, answers a save that is just too large.
 */
export async function createApp(options: AppOptions): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({ bodyLimit: MAX_SAVE_BYTES + 64 * 1024, logger: options.logRequests, trustProxy: true });
  const app = await NestFactory.create<NestFastifyApplication>(AppModule.forRoot(options), adapter, {
    logger: options.logRequests ? ['error', 'warn', 'log'] : ['error'],
  });
  app.setGlobalPrefix('api');
  await app.register(helmet);
  registerAuthRoutes(app.getHttpAdapter().getInstance(), options.auth);
  app.enableShutdownHooks();
  await app.init();
  return app;
}
