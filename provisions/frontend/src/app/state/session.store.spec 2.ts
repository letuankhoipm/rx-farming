import { TestBed } from '@angular/core/testing';
import { ApiResponse } from '@core/api/api-client';
import { AuthApi } from '@core/api/auth.api';
import type { SessionUser } from '@rxf/contracts';
import { readJson, removeKey, writeJson } from '@settings/safe-storage';
import { CloudSaveService } from './cloud-save.service';
import { GUEST_KEY, SESSION_USER_KEY, SessionStore } from './session.store';

const ANA: SessionUser = { id: 'u1', name: 'Ana', email: 'ana@example.test' };
const ok = <T>(body: T): ApiResponse<T> => ({ kind: 'ok', status: 200, body });

describe('SessionStore', () => {
  let api: jasmine.SpyObj<AuthApi>;
  let cloud: jasmine.SpyObj<CloudSaveService>;

  const create = (): SessionStore => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthApi, useValue: api },
        { provide: CloudSaveService, useValue: cloud },
      ],
    });
    return TestBed.inject(SessionStore);
  };

  beforeEach(() => {
    removeKey(SESSION_USER_KEY);
    removeKey(GUEST_KEY);
    api = jasmine.createSpyObj<AuthApi>('AuthApi', ['getSession', 'signIn', 'signUp', 'signOut']);
    cloud = jasmine.createSpyObj<CloudSaveService>('CloudSaveService', ['flush', 'close']);
    cloud.flush.and.resolveTo();
    api.signOut.and.resolveTo(ok(null));
  });

  afterEach(() => {
    removeKey(SESSION_USER_KEY);
    removeKey(GUEST_KEY);
  });

  it('knows the player the server names, and remembers them for offline play', async () => {
    api.getSession.and.resolveTo(ok(ANA));
    const store = create();
    await store.ready();
    expect(store.user()).toEqual(ANA);
    expect(store.status()).toBe('signedIn');
    expect(readJson(SESSION_USER_KEY)).toEqual(ANA);
  });

  it('asks the server only once per page', async () => {
    api.getSession.and.resolveTo(ok(null));
    const store = create();
    await Promise.all([store.ready(), store.ready()]);
    expect(api.getSession).toHaveBeenCalledTimes(1);
  });

  it('forgets a remembered player whose session is over', async () => {
    writeJson(SESSION_USER_KEY, ANA);
    api.getSession.and.resolveTo(ok(null));
    const store = create();
    expect(store.user()).toEqual(ANA);
    await store.ready();
    expect(store.user()).toBeNull();
    expect(store.status()).toBe('signedOut');
    expect(readJson(SESSION_USER_KEY)).toBeNull();
  });

  it('keeps the remembered player when the server cannot be reached', async () => {
    writeJson(SESSION_USER_KEY, ANA);
    api.getSession.and.resolveTo({ kind: 'network' });
    const store = create();
    await store.ready();
    expect(store.user()).toEqual(ANA);
    expect(store.status()).toBe('unknown');
  });

  it('ignores a broken remembered player', () => {
    writeJson(SESSION_USER_KEY, { id: 1 });
    expect(create().user()).toBeNull();
  });

  it('a guest is a guest until they sign in', async () => {
    const store = create();
    store.playAsGuest();
    expect(store.guest()).toBeTrue();
    expect(readJson(GUEST_KEY)).toBeTrue();
    api.signIn.and.resolveTo(ok(ANA));
    expect(await store.signIn('ana@example.test', 'password1')).toEqual({ ok: true });
    expect(store.guest()).toBeFalse();
    expect(readJson(GUEST_KEY)).toBeNull();
  });

  it('a failed sign-in gives the message to show and changes nothing', async () => {
    api.signIn.and.resolveTo({ kind: 'error', status: 401, body: { code: 'INVALID_EMAIL_OR_PASSWORD' } });
    const store = create();
    expect(await store.signIn('ana@example.test', 'wrong')).toEqual({ ok: false, message: 'Email or password is wrong.' });
    expect(store.user()).toBeNull();
  });

  it('registers with the farmer name and signs in', async () => {
    api.signUp.and.resolveTo(ok(ANA));
    const store = create();
    expect(await store.signUp('Ana', 'ana@example.test', 'password1')).toEqual({ ok: true });
    expect(api.signUp).toHaveBeenCalledOnceWith('Ana', 'ana@example.test', 'password1');
    expect(store.user()).toEqual(ANA);
  });

  it('edge case 14: signing out sends the pending cloud save first, then ends the session', async () => {
    api.getSession.and.resolveTo(ok(ANA));
    const store = create();
    await store.ready();
    const order: string[] = [];
    cloud.flush.and.callFake(async () => void order.push('flush'));
    api.signOut.and.callFake(async () => {
      order.push('signOut');
      return ok(null);
    });
    await store.signOut();
    expect(order).toEqual(['flush', 'signOut']);
    expect(cloud.close).toHaveBeenCalled();
    expect(store.user()).toBeNull();
    expect(readJson(SESSION_USER_KEY)).toBeNull();
  });
});
