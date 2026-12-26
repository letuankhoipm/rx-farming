import { DynamicModule, Global, Module } from '@nestjs/common';
import { AUTH, type Auth } from './auth/auth.js';
import { AuthOptionsController } from './auth/auth-options.controller.js';
import { SessionGuard } from './auth/session.guard.js';
import { DATABASE, type Database } from './db/database.js';
import { HealthController } from './health/health.controller.js';
import { SavesModule } from './saves/saves.module.js';

export interface AppDependencies {
  db: Database;
  auth: Auth;
}

/** The database and Better Auth come from outside, so tests can give an in-memory database. */
@Global()
@Module({})
class CoreModule {
  static forRoot(deps: AppDependencies): DynamicModule {
    return {
      module: CoreModule,
      providers: [{ provide: DATABASE, useValue: deps.db }, { provide: AUTH, useValue: deps.auth }, SessionGuard],
      exports: [DATABASE, AUTH, SessionGuard],
    };
  }
}

@Module({})
export class AppModule {
  static forRoot(deps: AppDependencies): DynamicModule {
    return { module: AppModule, imports: [CoreModule.forRoot(deps), SavesModule], controllers: [HealthController, AuthOptionsController] };
  }
}
