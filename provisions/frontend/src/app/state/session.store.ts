import { computed, inject, Injectable, signal } from '@angular/core';
import { AuthApi, authErrorMessage } from '@core/api/auth.api';
import type { SessionUser } from '@rxf/contracts';
import { asRecord, readJson, removeKey, writeJson } from '@settings/safe-storage';
import { CloudSaveService } from './cloud-save.service';

/** The last signed-in player, so the game still opens their farm when the server cannot be reached. */
export const SESSION_USER_KEY = 'rxf:session-user';
/** Set when the player chose to play without an account. */
export const GUEST_KEY = 'rxf:guest';

export type SessionStatus = 'unknown' | 'signedIn' | 'signedOut';

export type AuthOutcome = { ok: true } | { ok: false; message: string };

/**
 * Who is playing: a signed-in player, a guest, or nobody yet. The session itself is an httpOnly cookie the page cannot
 * read; this store only knows what the server last said, and keeps the player in `localStorage` for offline play.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly _api = inject(AuthApi);
  private readonly _cloud = inject(CloudSaveService);

  private readonly _user = signal<SessionUser | null>(readUser());
  private readonly _status = signal<SessionStatus>('unknown');
  private readonly _guest = signal(readJson(GUEST_KEY) === true);
  private _ready: Promise<void> | null = null;

  public readonly user = this._user.asReadonly();
  public readonly status = this._status.asReadonly();
  /** Plays without an account: the farm stays on this device. */
  public readonly guest = computed(() => this._user() === null && this._guest());

  /** Asks the server who is signed in, once per page; later calls wait for the same answer. */
  public ready(): Promise<void> {
    this._ready ??= this.refresh();
    return this._ready;
  }

  public async refresh(): Promise<void> {
    const response = await this._api.getSession();
    if (response.kind === 'ok') {
      if (response.body) this._setUser(response.body);
      else this._clearUser();
    }
    // No answer: keep the player we knew, so their own farm opens offline. The status stays `unknown`.
  }

  public async signIn(email: string, password: string): Promise<AuthOutcome> {
    const response = await this._api.signIn(email, password);
    if (response.kind !== 'ok') return { ok: false, message: authErrorMessage(response, 'signIn') };
    this._setUser(response.body);
    return { ok: true };
  }

  public async signUp(name: string, email: string, password: string): Promise<AuthOutcome> {
    const response = await this._api.signUp(name, email, password);
    if (response.kind !== 'ok') return { ok: false, message: authErrorMessage(response, 'signUp') };
    this._setUser(response.body);
    return { ok: true };
  }

  /** Sends what the cloud does not have yet, then ends the session. The local save of the player stays. */
  public async signOut(): Promise<void> {
    await this._cloud.flush();
    await this._api.signOut();
    this._cloud.close();
    this._clearUser();
  }

  public playAsGuest(): void {
    this._guest.set(true);
    writeJson(GUEST_KEY, true);
  }

  private _setUser(user: SessionUser): void {
    this._user.set(user);
    this._status.set('signedIn');
    this._guest.set(false);
    removeKey(GUEST_KEY);
    writeJson(SESSION_USER_KEY, user);
  }

  private _clearUser(): void {
    this._user.set(null);
    this._status.set('signedOut');
    removeKey(SESSION_USER_KEY);
  }
}

function readUser(): SessionUser | null {
  const raw = asRecord(readJson(SESSION_USER_KEY));
  if (!raw) return null;
  const { id, name, email } = raw;
  return typeof id === 'string' && typeof name === 'string' && typeof email === 'string' ? { id, name, email } : null;
}
