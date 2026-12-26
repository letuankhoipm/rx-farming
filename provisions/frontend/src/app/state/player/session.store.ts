import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { ApiResponse } from '@core/api/api-client';
import { AuthApi, authErrorMessage, GoogleTargets, googleStartErrorMessage } from '@core/api/auth.api';
import type { SessionUser } from '@rxf/contracts';
import { asRecord, readJson, removeKey, writeJson } from '@settings/safe-storage';
import { CloudSaveService } from './cloud-save.service';

/** The last signed-in player, so the game still opens their farm when the server cannot be reached. */
export const SESSION_USER_KEY = 'rxf:session-user';
/** Set when the player chose to play without an account. */
export const GUEST_KEY = 'rxf:guest';

export type SessionStatus = 'unknown' | 'signedIn' | 'signedOut';

export type AuthOutcome = { ok: true } | { ok: false; message: string };

/** Leaves the game for another site (Google's sign-in page); tests give a fake. */
export const LEAVE_PAGE = new InjectionToken<(url: string) => void>('LEAVE_PAGE', {
  providedIn: 'root',
  factory: () => (url) => window.location.assign(url),
});

/** How the last "Link Google account" ended, for the settings tab (RXF-020); `code` is Better Auth's `?error=`. */
export type GoogleLinkNotice = { ok: true } | { ok: false; code: string };

/**
 * Who is playing: a signed-in player, a guest, or nobody yet. The session itself is an httpOnly cookie the page cannot
 * read; this store only knows what the server last said, and keeps the player in `localStorage` for offline play.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly _api = inject(AuthApi);
  private readonly _cloud = inject(CloudSaveService);
  private readonly _leavePage = inject(LEAVE_PAGE);

  private readonly _user = signal<SessionUser | null>(readUser());
  private readonly _status = signal<SessionStatus>('unknown');
  private readonly _guest = signal(readJson(GUEST_KEY) === true);
  private readonly _googleOffered = signal(false);
  private readonly _googleLinked = signal<boolean | null>(null);
  private readonly _googleLinkNotice = signal<GoogleLinkNotice | null>(null);
  private _ready: Promise<void> | null = null;

  public readonly user = this._user.asReadonly();
  public readonly status = this._status.asReadonly();
  /** Plays without an account: the farm stays on this device. */
  public readonly guest = computed(() => this._user() === null && this._guest());
  /** The server has "Sign in with Google" set up (RXF-020). */
  public readonly googleOffered = this._googleOffered.asReadonly();
  /** Whether the signed-in player's account has Google linked; `null` until asked. */
  public readonly googleLinked = this._googleLinked.asReadonly();
  public readonly googleLinkNotice = this._googleLinkNotice.asReadonly();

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

  /** Asks the server whether to offer Google. Without an answer the button stays hidden. */
  public async loadSignInOptions(): Promise<void> {
    const response = await this._api.getAuthOptions();
    this._googleOffered.set(response.kind === 'ok' && response.body.google === true);
  }

  /** Leaves for Google's account chooser; comes back to `targets.returnTo`, or to `targets.errorTo` with `?error=`. */
  public async signInWithGoogle(targets: GoogleTargets): Promise<AuthOutcome> {
    return this._goToGoogle(await this._api.startGoogleSignIn(targets));
  }

  /** As `signInWithGoogle`, but links the Google account to the signed-in player. */
  public async linkGoogle(targets: GoogleTargets): Promise<AuthOutcome> {
    this._googleLinkNotice.set(null);
    return this._goToGoogle(await this._api.startGoogleLink(targets));
  }

  /** Asks which ways to sign in the player's account has. Without an answer nothing changes. */
  public async refreshGoogleLinked(): Promise<void> {
    if (!this._user()) return;
    const response = await this._api.listProviders();
    if (response.kind === 'ok') this._googleLinked.set(response.body.includes('google'));
  }

  /** The game came back from linking Google: `error` is Better Auth's `?error=` code, `null` when it worked. */
  public noteGoogleLink(error: string | null): void {
    this._googleLinkNotice.set(error === null ? { ok: true } : { ok: false, code: error });
    if (error === null) this._googleLinked.set(true);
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

  private _goToGoogle(response: ApiResponse<{ url: string }>): AuthOutcome {
    if (response.kind !== 'ok' || typeof response.body?.url !== 'string') return { ok: false, message: googleStartErrorMessage(response) };
    this._leavePage(response.body.url);
    return { ok: true };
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
    this._googleLinked.set(null);
    this._googleLinkNotice.set(null);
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
