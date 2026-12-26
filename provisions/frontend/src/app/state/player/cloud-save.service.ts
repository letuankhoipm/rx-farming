import { inject, Injectable, NgZone, signal } from '@angular/core';
import { SaveApi } from '@core/api/save.api';
import { CloudSaveData, CloudSaveResponse, ConflictResponse, MAX_SAVE_BYTES, SaveMode } from '@rxf/contracts';
import { asRecord, readJson, removeKey, writeJson } from '@settings/safe-storage';
import { LocalSaveListener } from './local-save-listener';
import { backupSaveKey, MY_LAND_GUEST_SAVE_KEY, playerSaveKey, shopSaveKey, syncStateKey } from './save-keys';

/** What the HUD shows about the cloud copy. `off`: nothing is synced (a guest, the demo farm). */
export type CloudSyncStatus = 'off' | 'saved' | 'saving' | 'offline' | 'conflict' | 'signedOut' | 'error';

/** The cloud copy follows a change after this quiet time… */
export const UPLOAD_DELAY_MS = 5000;
/** …but never later than this after the first change it has not sent. */
export const UPLOAD_MAX_WAIT_MS = 30_000;
/** Waits before trying again after no answer or a 429; the last one repeats. */
export const RETRY_DELAYS_MS: readonly number[] = [5000, 15_000, 60_000];
/** Browsers send at most 64 KB of `keepalive` requests per page; keep some room for the headers. */
export const KEEPALIVE_MAX_BYTES = 60 * 1024;

const MODE: SaveMode = 'my-land';

/** How a player's local save stands against the cloud, kept at `<saveKey>:sync`. */
export interface SyncState {
  /** The cloud revision the local save is based on; `null` before the first upload. */
  baseRevision: number | null;
  /** The local save has changes the cloud does not have for sure. */
  dirty: boolean;
  /** Uploads that were sent but whose answer never came: the server may have stored one of them. */
  sentIds: string[];
}

const NEW_SYNC: SyncState = { baseRevision: null, dirty: false, sentIds: [] };

/**
 * Keeps the signed-in player's land in the cloud (RXF-012). `open()` runs before the farm is created and leaves the
 * save to play in the local keys, so the farm and the shop read it as before. While the game runs, `start()` follows
 * the local saves and uploads them a moment later, and once more when the page hides. The local save is always written
 * first and never waits for the cloud.
 *
 * Opening rules (requirements §3): the cloud copy wins unless the local save has changes made on top of the cloud's
 * current revision; a local save that loses is kept as a backup. A guest farm is taken over by the first account that
 * signs in on this browser if that account has no cloud save yet.
 */
@Injectable({ providedIn: 'root' })
export class CloudSaveService implements LocalSaveListener {
  private readonly _api = inject(SaveApi);
  private readonly _zone = inject(NgZone);

  private readonly _status = signal<CloudSyncStatus>('off');
  public readonly status = this._status.asReadonly();

  /** The local key of the opened player's save. */
  private _key: string | null = null;
  private _running = false;
  /** A conflict or a lost session: nothing is uploaded until the game is opened again. */
  private _halted = false;
  private _timer: ReturnType<typeof setTimeout> | null = null;
  private _firstPendingAt: number | null = null;
  private _retries = 0;
  private _inFlight: Promise<void> | null = null;
  private _again = false;
  /** Local saves seen in this page, so an upload knows whether something changed while it was on its way. */
  private _changes = 0;

  /** The local key of the opened player's save, or `null` before `open()`. */
  public get saveKey(): string | null {
    return this._key;
  }

  /** Reads the cloud copy of the player's land and puts the save to play in the local keys. Never throws. */
  public async open(userId: string): Promise<void> {
    this.stop();
    const key = playerSaveKey(userId);
    this._key = key;
    this._halted = false;
    this._retries = 0;
    const response = await this._api.get(MODE);
    if (this._key !== key) return;

    if (response.kind === 'ok') {
      this._openWithCloud(key, response.body);
      this._status.set('saved');
    } else if (response.kind === 'error' && response.status === 404) {
      this._openWithoutCloud(key);
      this._status.set('saved');
    } else if (response.kind === 'error' && response.status === 401) {
      this._halt('signedOut');
    } else {
      // No answer: play the local save; the cloud copy is checked by the next upload.
      this._status.set('offline');
    }
  }

  /** Starts following the local saves of `saveKey`, if it is the opened player's. Other modes are not synced. */
  public start(saveKey: string | null): void {
    if (this._running || this._key === null || saveKey !== this._key) return;
    this._running = true;
    window.addEventListener('pagehide', this._onPageHide);
    if (!this._halted && this._readSync(this._key).dirty) this._schedule(0);
  }

  /** Stops following; a pending upload is still sent (the page is alive). */
  public stop(): void {
    if (!this._running) return;
    this._running = false;
    window.removeEventListener('pagehide', this._onPageHide);
    void this.flush();
  }

  /** Sends what the cloud does not have yet, now, and waits for the answer. Used before signing out. */
  public async flush(): Promise<void> {
    this._cancelTimer();
    if (this._inFlight) await this._inFlight;
    if (this._key !== null && !this._halted && this._readSync(this._key).dirty) await this._upload();
  }

  /** Forgets the opened player (after signing out). */
  public close(): void {
    this.stop();
    this._cancelTimer();
    this._key = null;
    this._status.set('off');
  }

  public localSaved(saveKey: string): void {
    if (!this._running || saveKey !== this._key) return;
    this._changes += 1;
    const sync = this._readSync(saveKey);
    if (!sync.dirty) this._writeSync(saveKey, { ...sync, dirty: true });
    if (!this._halted) this._schedule(UPLOAD_DELAY_MS);
  }

  private _openWithoutCloud(key: string): void {
    if (readJson(key) !== null) {
      this._writeSync(key, { baseRevision: null, dirty: true, sentIds: [] });
      return;
    }
    const guestFarm = readJson(MY_LAND_GUEST_SAVE_KEY);
    if (guestFarm !== null) {
      // The guest's farm becomes this account's; nothing else may take it over later.
      writeJson(key, guestFarm);
      const guestShop = readJson(shopSaveKey(MY_LAND_GUEST_SAVE_KEY));
      if (guestShop !== null) writeJson(shopSaveKey(key), guestShop);
      removeKey(MY_LAND_GUEST_SAVE_KEY);
      removeKey(shopSaveKey(MY_LAND_GUEST_SAVE_KEY));
      this._writeSync(key, { baseRevision: null, dirty: true, sentIds: [] });
      return;
    }
    this._writeSync(key, NEW_SYNC);
  }

  private _openWithCloud(key: string, cloud: CloudSaveResponse): void {
    const local = readJson(key);
    let sync = this._readSync(key, local !== null);
    if (cloud.saveId !== null && sync.sentIds.includes(cloud.saveId)) {
      // The cloud holds an upload of this browser whose answer was lost; the local save is that one or newer.
      sync = { ...sync, baseRevision: cloud.revision, sentIds: [] };
    }
    if (local !== null && sync.dirty && sync.baseRevision === cloud.revision) {
      this._writeSync(key, { ...sync, sentIds: [] });
      return;
    }
    if (local !== null && sync.dirty) {
      writeJson(backupSaveKey(key), { farm: local, shop: readJson(shopSaveKey(key)), replacedAt: new Date().toISOString() });
    }
    writeJson(key, cloud.data.farm);
    if (cloud.data.shop === null) removeKey(shopSaveKey(key));
    else writeJson(shopSaveKey(key), cloud.data.shop);
    this._writeSync(key, { baseRevision: cloud.revision, dirty: false, sentIds: [] });
  }

  private readonly _onPageHide = (): void => {
    // The farm and the shop flushed their local saves on this same event, just before.
    this._cancelTimer();
    if (this._key !== null && !this._halted && !this._inFlight && this._readSync(this._key).dirty) void this._send(true);
  };

  private _schedule(delay: number): void {
    const now = Date.now();
    this._firstPendingAt ??= now;
    const wait = Math.max(0, Math.min(delay, this._firstPendingAt + UPLOAD_MAX_WAIT_MS - now));
    this._setTimer(wait);
  }

  private _scheduleRetry(): void {
    const delay = RETRY_DELAYS_MS[Math.min(this._retries, RETRY_DELAYS_MS.length - 1)];
    this._retries += 1;
    this._firstPendingAt = null;
    this._setTimer(delay);
  }

  private _setTimer(wait: number): void {
    if (this._timer !== null) clearTimeout(this._timer);
    // Outside the zone: a pending upload is no reason to check the view.
    this._zone.runOutsideAngular(() => (this._timer = setTimeout(() => void this._upload(), wait)));
  }

  private _cancelTimer(): void {
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = null;
    this._firstPendingAt = null;
  }

  private _upload(): Promise<void> {
    this._timer = null;
    this._firstPendingAt = null;
    if (this._inFlight) {
      this._again = true;
      return this._inFlight;
    }
    this._inFlight = this._send(false).finally(() => {
      this._inFlight = null;
      if (this._again) {
        this._again = false;
        if (this._key !== null && !this._halted && this._readSync(this._key).dirty) this._schedule(UPLOAD_DELAY_MS);
      }
    });
    return this._inFlight;
  }

  private async _send(keepalive: boolean): Promise<void> {
    const key = this._key;
    if (key === null) return;
    const sync = this._readSync(key);
    if (!sync.dirty) return;
    const body = this._localBody(key);
    if (body === null) return;
    const bytes = new TextEncoder().encode(JSON.stringify(body)).length;
    if (bytes > MAX_SAVE_BYTES) {
      this._status.set('error');
      return;
    }
    if (keepalive && bytes > KEEPALIVE_MAX_BYTES) return;

    const saveId = newSaveId();
    // Kept before sending: if the answer is lost, the next opening can still tell whether this upload arrived.
    this._writeSync(key, { ...sync, sentIds: [...sync.sentIds.slice(-4), saveId] });
    const changesAtStart = this._changes;
    if (!keepalive) this._status.set('saving');
    const response = await this._api.put(MODE, body, sync.baseRevision, saveId, { keepalive });
    if (this._key !== key) return;

    if (response.kind === 'ok') {
      const changed = this._changes !== changesAtStart;
      this._retries = 0;
      this._writeSync(key, { baseRevision: response.body.revision, dirty: changed, sentIds: [] });
      this._status.set('saved');
      if (changed && this._running) this._schedule(UPLOAD_DELAY_MS);
      return;
    }
    if (response.kind === 'network' || response.status === 429 || response.status >= 500) {
      this._status.set('offline');
      if (this._running) this._scheduleRetry();
      return;
    }
    const sent = this._readSync(key);
    if (response.status === 409) {
      const current = (response.body as ConflictResponse | null)?.current;
      if (current?.saveId && sent.sentIds.includes(current.saveId)) {
        // One of this browser's earlier uploads did arrive: the cloud is ours, so build on it and send again.
        this._writeSync(key, { baseRevision: current.revision, dirty: true, sentIds: [] });
        if (this._running) this._schedule(0);
        return;
      }
      this._writeSync(key, { ...sent, sentIds: [] });
      this._halt('conflict');
      return;
    }
    this._writeSync(key, { ...sent, sentIds: [] });
    if (response.status === 401) {
      this._halt('signedOut');
      return;
    }
    // Refused for its content (400, 413, 422) or a cloud save that is gone (404): a later change may fix it.
    this._status.set('error');
  }

  private _halt(status: 'conflict' | 'signedOut'): void {
    this._halted = true;
    this._cancelTimer();
    this._status.set(status);
  }

  private _localBody(key: string): CloudSaveData | null {
    const farm = asRecord(readJson(key));
    if (farm === null || typeof farm['version'] !== 'number') return null;
    return { farm: farm as CloudSaveData['farm'], shop: asRecord(readJson(shopSaveKey(key))) };
  }

  /** The stored sync state; a broken or missing one counts as `dirty` when there is a local save it should cover. */
  private _readSync(key: string, hasLocal = true): SyncState {
    const raw = asRecord(readJson(syncStateKey(key)));
    if (raw === null) return { ...NEW_SYNC, dirty: hasLocal && readJson(key) !== null };
    const base = raw['baseRevision'];
    const sentIds = Array.isArray(raw['sentIds']) ? raw['sentIds'].filter((id): id is string => typeof id === 'string') : [];
    return {
      baseRevision: typeof base === 'number' && Number.isInteger(base) && base > 0 ? base : null,
      dirty: raw['dirty'] === true,
      sentIds,
    };
  }

  private _writeSync(key: string, sync: SyncState): void {
    writeJson(syncStateKey(key), sync);
  }
}

/** A random id for one upload. `crypto.randomUUID` needs a secure context, which `start:mobile` over LAN is not. */
function newSaveId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
