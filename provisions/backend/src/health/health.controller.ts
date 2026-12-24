import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../db/database.js';

/** For the host's health check: up only while the database answers. */
@Controller('health')
export class HealthController {
  constructor(@Inject(DATABASE) private readonly _db: Database) {}

  @Get()
  public async get(): Promise<{ status: 'ok' }> {
    try {
      await this._db.execute(sql`select 1`);
    } catch {
      throw new ServiceUnavailableException({ status: 'down' });
    }
    return { status: 'ok' };
  }
}
