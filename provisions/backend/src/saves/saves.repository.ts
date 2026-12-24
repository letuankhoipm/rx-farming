import { Inject, Injectable } from '@nestjs/common';
import type { CloudSaveData, CloudSaveResponse, SaveMode } from '@rxf/contracts';
import { and, eq, sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../db/database.js';
import { farmSave } from '../db/schema.js';

export interface SaveWrite {
  data: CloudSaveData;
  saveVersion: number;
  saveId: string | null;
}

export interface WrittenRevision {
  revision: number;
  updatedAt: Date;
}

@Injectable()
export class SavesRepository {
  constructor(@Inject(DATABASE) private readonly _db: Database) {}

  public async find(userId: string, mode: SaveMode): Promise<CloudSaveResponse | null> {
    const [row] = await this._db
      .select()
      .from(farmSave)
      .where(and(eq(farmSave.userId, userId), eq(farmSave.mode, mode)))
      .limit(1);
    if (!row) return null;
    return {
      data: row.data as CloudSaveData,
      revision: row.revision,
      updatedAt: row.updatedAt.toISOString(),
      saveId: row.clientSaveId,
    };
  }

  /** The first save of this player and mode, as revision 1; `null` when one exists already. */
  public async create(userId: string, mode: SaveMode, write: SaveWrite): Promise<WrittenRevision | null> {
    const [row] = await this._db
      .insert(farmSave)
      .values({ userId, mode, revision: 1, saveVersion: write.saveVersion, clientSaveId: write.saveId, data: write.data })
      .onConflictDoNothing()
      .returning({ revision: farmSave.revision, updatedAt: farmSave.updatedAt });
    return row ?? null;
  }

  /**
   * Replaces the save if it is still at `expected`, in one statement, so two writes based on the same revision cannot
   * both succeed. `null` when the revision has moved on, or there is no save.
   */
  public async update(userId: string, mode: SaveMode, expected: number, write: SaveWrite): Promise<WrittenRevision | null> {
    const [row] = await this._db
      .update(farmSave)
      .set({
        data: write.data,
        saveVersion: write.saveVersion,
        clientSaveId: write.saveId,
        revision: sql`${farmSave.revision} + 1`,
        updatedAt: sql`now()`,
      })
      .where(and(eq(farmSave.userId, userId), eq(farmSave.mode, mode), eq(farmSave.revision, expected)))
      .returning({ revision: farmSave.revision, updatedAt: farmSave.updatedAt });
    return row ?? null;
  }
}
