import { Inject, Injectable } from '@nestjs/common';
import {
  type CloudSaveResponse,
  MAX_PLANTING_SAVE_VERSION,
  MAX_SAVE_BYTES,
  type PutSaveResponse,
  type SaveMode,
} from '@rxf/contracts';
import { cloudSaveSchema } from '@rxf/contracts/schema';
import { FixedWindowLimiter } from './rate-limiter.js';
import { SavesRepository } from './saves.repository.js';

/** Injection token of the limiter of save writes: 30 a minute per player. */
export const SAVE_WRITE_LIMITER = Symbol('SAVE_WRITE_LIMITER');

export function createSaveWriteLimiter(): FixedWindowLimiter {
  return new FixedWindowLimiter(30, 60_000);
}

/** What the write is based on: the revision in `If-Match`, or `'new'` for `If-None-Match: *`. */
export type SaveBase = number | 'new';

export type PutResult =
  | { ok: true; value: PutSaveResponse }
  | { ok: false; reason: 'invalid_save' | 'too_large' | 'unsupported_version' | 'rate_limited' }
  | { ok: false; reason: 'conflict'; current: CloudSaveResponse | null };

/**
 * Stores each player's cloud save as it comes, checked only for its outer shape, size and version: the client repairs
 * plots on load, and nothing on the server relies on the content until RXF-013. Every check runs before the write.
 */
@Injectable()
export class SavesService {
  constructor(
    private readonly _repository: SavesRepository,
    @Inject(SAVE_WRITE_LIMITER) private readonly _limiter: FixedWindowLimiter,
  ) {}

  public get(userId: string, mode: SaveMode): Promise<CloudSaveResponse | null> {
    return this._repository.find(userId, mode);
  }

  public async put(userId: string, mode: SaveMode, body: unknown, base: SaveBase, saveId: string | null): Promise<PutResult> {
    if (Buffer.byteLength(JSON.stringify(body ?? null), 'utf8') > MAX_SAVE_BYTES) return { ok: false, reason: 'too_large' };
    const parsed = cloudSaveSchema.safeParse(body);
    if (!parsed.success) return { ok: false, reason: 'invalid_save' };
    const data = parsed.data;
    if (data.farm.version > MAX_PLANTING_SAVE_VERSION) return { ok: false, reason: 'unsupported_version' };
    if (!this._limiter.hit(userId)) return { ok: false, reason: 'rate_limited' };

    const write = { data, saveVersion: data.farm.version, saveId };
    const written =
      base === 'new'
        ? await this._repository.create(userId, mode, write)
        : await this._repository.update(userId, mode, base, write);
    if (!written) return { ok: false, reason: 'conflict', current: await this._repository.find(userId, mode) };
    return { ok: true, value: { revision: written.revision, updatedAt: written.updatedAt.toISOString() } };
  }
}
