import { fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { ApiResponse } from '@core/api/api-client';
import { SaveApi } from '@core/api/save.api';
import { PLANTING_SAVE_VERSION } from '@farming/index';
import { CloudSaveData, CloudSaveResponse, MAX_PLANTING_SAVE_VERSION, MAX_SAVE_BYTES, PutSaveResponse } from '@rxf/contracts';
import { readJson, writeJson } from '@settings/safe-storage';
import { CloudSaveService, KEEPALIVE_MAX_BYTES, RETRY_DELAYS_MS, SyncState, UPLOAD_DELAY_MS, UPLOAD_MAX_WAIT_MS } from './cloud-save.service';
import { backupSaveKey, MY_LAND_GUEST_SAVE_KEY, playerSaveKey, shopSaveKey, syncStateKey } from './save-keys';

const USER = 'u1';
const KEY = playerSaveKey(USER);
const farm = (tag: string) => ({ version: 4, plots: [], tag });
const shop = (silver: number) => ({ silver, gold: 1, items: {} });

function cloud(revision: number, data: CloudSaveData, saveId: string | null = null): CloudSaveResponse {
  return { data, revision, updatedAt: '2026-12-24T00:00:00.000Z', saveId };
}

const ok = <T>(body: T): ApiResponse<T> => ({ kind: 'ok', status: 200, body });
const fail = (status: number, body: unknown = null): ApiResponse<never> => ({ kind: 'error', status, body });
const offline: ApiResponse<never> = { kind: 'network' };
const written = (revision: number): ApiResponse<PutSaveResponse> => ok({ revision, updatedAt: '2026-12-24T00:00:01.000Z' });

describe('CloudSaveService', () => {
  let api: jasmine.SpyObj<SaveApi>;
  let service: CloudSaveService;

  const sync = (): SyncState => readJson(syncStateKey(KEY)) as SyncState;
  const setSync = (state: SyncState) => writeJson(syncStateKey(KEY), state);
  /** What the farm and the shop save services do after a change. */
  const changeLocally = (tag: string) => {
    writeJson(KEY, farm(tag));
    service.localSaved(KEY);
  };

  const clearStorage = () => {
    for (const key of Object.keys(localStorage)) if (key.startsWith(MY_LAND_GUEST_SAVE_KEY)) localStorage.removeItem(key);
  };

  beforeEach(() => {
    clearStorage();
    api = jasmine.createSpyObj<SaveApi>('SaveApi', ['get', 'put']);
    api.put.and.resolveTo(written(1));
    TestBed.configureTestingModule({ providers: [{ provide: SaveApi, useValue: api }] });
    service = TestBed.inject(CloudSaveService);
  });

  afterEach(() => {
    service.close();
    clearStorage();
  });

  it('accepts exactly the save versions the game writes', () => {
    expect(MAX_PLANTING_SAVE_VERSION).toBe(PLANTING_SAVE_VERSION);
  });

  describe('opening the game (requirements §3)', () => {
    it('no cloud save and no local save: a new farm, nothing to send until a change', async () => {
      api.get.and.resolveTo(fail(404));
      await service.open(USER);
      expect(readJson(KEY)).toBeNull();
      expect(sync()).toEqual({ baseRevision: null, dirty: false, sentIds: [] });
      expect(service.status()).toBe('saved');
    });

    it('no cloud save, a local save: the local one is uploaded as the first save', fakeAsync(() => {
      writeJson(KEY, farm('local'));
      writeJson(shopSaveKey(KEY), shop(5));
      api.get.and.resolveTo(fail(404));
      void service.open(USER);
      flushMicrotasks();
      service.start(KEY);
      tick(0);
      expect(api.put).toHaveBeenCalledOnceWith('my-land', { farm: farm('local'), shop: shop(5) }, null, jasmine.any(String), { keepalive: false });
      expect(sync()).toEqual({ baseRevision: 1, dirty: false, sentIds: [] });
    }));

    it('a cloud save and no local save: the cloud one is opened', async () => {
      api.get.and.resolveTo(ok(cloud(3, { farm: farm('cloud'), shop: shop(9) })));
      await service.open(USER);
      expect(readJson(KEY)).toEqual(farm('cloud'));
      expect(readJson(shopSaveKey(KEY))).toEqual(shop(9));
      expect(sync()).toEqual({ baseRevision: 3, dirty: false, sentIds: [] });
    });

    it('a cloud save and a local save in sync with it: the cloud one is opened', async () => {
      writeJson(KEY, farm('old'));
      setSync({ baseRevision: 2, dirty: false, sentIds: [] });
      api.get.and.resolveTo(ok(cloud(3, { farm: farm('newer, from another device'), shop: null })));
      await service.open(USER);
      expect(readJson(KEY)).toEqual(farm('newer, from another device'));
      expect(readJson(shopSaveKey(KEY))).toBeNull();
      expect(readJson(backupSaveKey(KEY))).toBeNull();
    });

    it('local changes made on top of the current cloud revision: the local one is opened and uploaded', fakeAsync(() => {
      writeJson(KEY, farm('local changes'));
      setSync({ baseRevision: 3, dirty: true, sentIds: [] });
      api.get.and.resolveTo(ok(cloud(3, { farm: farm('cloud'), shop: null })));
      api.put.and.resolveTo(written(4));
      void service.open(USER);
      flushMicrotasks();
      expect(readJson(KEY)).toEqual(farm('local changes'));
      service.start(KEY);
      tick(0);
      expect(api.put).toHaveBeenCalledOnceWith('my-land', jasmine.objectContaining({ farm: farm('local changes') }), 3, jasmine.any(String), { keepalive: false });
      expect(sync().baseRevision).toBe(4);
    }));

    it('Q7: local changes on an older revision lose to the cloud, and are kept as a backup', async () => {
      writeJson(KEY, farm('local changes'));
      writeJson(shopSaveKey(KEY), shop(1));
      setSync({ baseRevision: 2, dirty: true, sentIds: [] });
      api.get.and.resolveTo(ok(cloud(3, { farm: farm('cloud'), shop: shop(7) })));
      await service.open(USER);
      expect(readJson(KEY)).toEqual(farm('cloud'));
      expect(readJson(backupSaveKey(KEY))).toEqual({ farm: farm('local changes'), shop: shop(1), replacedAt: jasmine.any(String) });
      expect(sync()).toEqual({ baseRevision: 3, dirty: false, sentIds: [] });
    });

    it("a lost answer: the cloud holds this browser's last upload, so the local save is not a conflict", async () => {
      writeJson(KEY, farm('sent when the page closed'));
      setSync({ baseRevision: 2, dirty: true, sentIds: ['last-upload'] });
      api.get.and.resolveTo(ok(cloud(3, { farm: farm('sent when the page closed'), shop: null }, 'last-upload')));
      await service.open(USER);
      expect(readJson(backupSaveKey(KEY))).toBeNull();
      expect(sync()).toEqual({ baseRevision: 3, dirty: true, sentIds: [] });
    });

    it('a broken sync record with a local save counts as changes not sent', async () => {
      writeJson(KEY, farm('local'));
      writeJson(syncStateKey(KEY), 'garbage');
      api.get.and.resolveTo(ok(cloud(1, { farm: farm('cloud'), shop: null })));
      await service.open(USER);
      expect(readJson(KEY)).toEqual(farm('cloud'));
      expect(readJson(backupSaveKey(KEY))).not.toBeNull();
    });

    it('the server cannot be reached: the local save is played and the status is offline', async () => {
      writeJson(KEY, farm('local'));
      api.get.and.resolveTo(offline);
      await service.open(USER);
      expect(readJson(KEY)).toEqual(farm('local'));
      expect(service.status()).toBe('offline');
    });

    it('a lost session when opening: the local save is played and the status asks to sign in', async () => {
      api.get.and.resolveTo(fail(401));
      await service.open(USER);
      expect(service.status()).toBe('signedOut');
    });

    it('a guest farm is taken over by an account without a cloud save', async () => {
      writeJson(MY_LAND_GUEST_SAVE_KEY, farm('guest'));
      writeJson(shopSaveKey(MY_LAND_GUEST_SAVE_KEY), shop(3));
      api.get.and.resolveTo(fail(404));
      await service.open(USER);
      expect(readJson(KEY)).toEqual(farm('guest'));
      expect(readJson(shopSaveKey(KEY))).toEqual(shop(3));
      expect(readJson(MY_LAND_GUEST_SAVE_KEY)).toBeNull();
      expect(readJson(shopSaveKey(MY_LAND_GUEST_SAVE_KEY))).toBeNull();
      expect(sync().dirty).toBeTrue();
    });

    it('edge case 11: a guest farm (or a save from before accounts) is taken over once, by the first account only', async () => {
      writeJson(MY_LAND_GUEST_SAVE_KEY, farm('guest'));
      api.get.and.resolveTo(fail(404));
      await service.open('first');
      await service.open('second');
      expect(readJson(playerSaveKey('first'))).toEqual(farm('guest'));
      expect(readJson(playerSaveKey('second'))).toBeNull();
    });

    it("a guest farm stays the guest's when the account already has a cloud save", async () => {
      writeJson(MY_LAND_GUEST_SAVE_KEY, farm('guest'));
      api.get.and.resolveTo(ok(cloud(1, { farm: farm('cloud'), shop: null })));
      await service.open(USER);
      expect(readJson(MY_LAND_GUEST_SAVE_KEY)).toEqual(farm('guest'));
      expect(readJson(KEY)).toEqual(farm('cloud'));
    });

    it('edge case 10: two players on one browser each get their own local save', async () => {
      api.get.and.resolveTo(ok(cloud(1, { farm: farm('ana'), shop: null })));
      await service.open('ana');
      api.get.and.resolveTo(ok(cloud(1, { farm: farm('bao'), shop: null })));
      await service.open('bao');
      expect(readJson(playerSaveKey('ana'))).toEqual(farm('ana'));
      expect(readJson(playerSaveKey('bao'))).toEqual(farm('bao'));
    });
  });

  describe('while the game runs', () => {
    const openFresh = () => {
      api.get.and.resolveTo(fail(404));
      void service.open(USER);
      flushMicrotasks();
      service.start(KEY);
    };

    it('uploads 5 s after the last change', fakeAsync(() => {
      openFresh();
      changeLocally('a');
      tick(UPLOAD_DELAY_MS - 1);
      expect(api.put).not.toHaveBeenCalled();
      tick(1);
      expect(api.put).toHaveBeenCalledTimes(1);
    }));

    it('uploads at most 30 s after the first change, even while changes keep coming', fakeAsync(() => {
      openFresh();
      for (let t = 0; t < UPLOAD_MAX_WAIT_MS - 4000; t += 4000) {
        changeLocally(`c${t}`);
        tick(4000);
      }
      expect(api.put).not.toHaveBeenCalled();
      changeLocally('last');
      tick(4000);
      expect(api.put).toHaveBeenCalledTimes(1);
    }));

    it('ignores the saves of other modes and of other players', fakeAsync(() => {
      openFresh();
      service.localSaved('demo-farm:save');
      service.localSaved(playerSaveKey('someone else'));
      tick(UPLOAD_MAX_WAIT_MS);
      expect(api.put).not.toHaveBeenCalled();
    }));

    it('a change during an upload is sent after it', fakeAsync(() => {
      openFresh();
      let answer!: (value: ApiResponse<PutSaveResponse>) => void;
      api.put.and.returnValue(new Promise((resolve) => (answer = resolve)));
      changeLocally('a');
      tick(UPLOAD_DELAY_MS);
      expect(service.status()).toBe('saving');
      changeLocally('b');
      answer(written(1));
      flushMicrotasks();
      expect(sync()).toEqual({ baseRevision: 1, dirty: true, sentIds: [] });
      api.put.and.resolveTo(written(2));
      tick(UPLOAD_DELAY_MS);
      expect(api.put.calls.mostRecent().args[1].farm).toEqual(farm('b'));
      expect(api.put.calls.mostRecent().args[2]).toBe(1);
      expect(sync().dirty).toBeFalse();
      expect(service.status()).toBe('saved');
    }));

    it('edge case 2: a conflict stops syncing; local saving goes on', fakeAsync(() => {
      openFresh();
      api.put.and.resolveTo(fail(409, { error: 'conflict', current: cloud(5, { farm: farm('other device'), shop: null }, 'not-ours') }));
      changeLocally('a');
      tick(UPLOAD_DELAY_MS);
      expect(service.status()).toBe('conflict');
      changeLocally('b');
      tick(UPLOAD_MAX_WAIT_MS);
      expect(api.put).toHaveBeenCalledTimes(1);
      expect(readJson(KEY)).toEqual(farm('b'));
      expect(sync().dirty).toBeTrue();
    }));

    it("a 409 for one of this browser's own lost uploads is no conflict: it builds on it and sends again", fakeAsync(() => {
      openFresh();
      api.put.and.resolveTo(offline);
      changeLocally('a');
      tick(UPLOAD_DELAY_MS);
      const lostId = sync().sentIds[0];
      api.put.and.returnValues(
        Promise.resolve(fail(409, { error: 'conflict', current: cloud(1, { farm: farm('a'), shop: null }, lostId) })),
        Promise.resolve(written(2)),
      );
      tick(RETRY_DELAYS_MS[0]);
      expect(service.status()).toBe('saved');
      expect(api.put.calls.mostRecent().args[2]).toBe(1);
      expect(sync()).toEqual({ baseRevision: 2, dirty: false, sentIds: [] });
    }));

    it('edge case 7: a lost session stops syncing and asks to sign in; local saving goes on', fakeAsync(() => {
      openFresh();
      api.put.and.resolveTo(fail(401));
      changeLocally('a');
      tick(UPLOAD_DELAY_MS);
      expect(service.status()).toBe('signedOut');
      changeLocally('b');
      tick(UPLOAD_MAX_WAIT_MS);
      expect(api.put).toHaveBeenCalledTimes(1);
      expect(sync().dirty).toBeTrue();
    }));

    it('edge case 7: after signing in again, the next opening sends the changes', fakeAsync(() => {
      openFresh();
      api.put.and.resolveTo(fail(401));
      changeLocally('a');
      tick(UPLOAD_DELAY_MS);
      service.stop();
      api.get.and.resolveTo(fail(404));
      api.put.and.resolveTo(written(1));
      void service.open(USER);
      flushMicrotasks();
      service.start(KEY);
      tick(0);
      expect(service.status()).toBe('saved');
      expect(sync().dirty).toBeFalse();
    }));

    it('edge case 8: without network it retries after 5 s, 15 s, 60 s, then every 60 s', fakeAsync(() => {
      openFresh();
      api.put.and.resolveTo(offline);
      changeLocally('a');
      tick(UPLOAD_DELAY_MS);
      expect(service.status()).toBe('offline');
      const calls = () => api.put.calls.count();
      tick(RETRY_DELAYS_MS[0] - 1);
      expect(calls()).toBe(1);
      tick(1);
      expect(calls()).toBe(2);
      tick(RETRY_DELAYS_MS[1]);
      expect(calls()).toBe(3);
      tick(RETRY_DELAYS_MS[2]);
      expect(calls()).toBe(4);
      tick(RETRY_DELAYS_MS[2]);
      expect(calls()).toBe(5);
      api.put.and.resolveTo(written(1));
      tick(RETRY_DELAYS_MS[2]);
      expect(service.status()).toBe('saved');
      expect(readJson(KEY)).toEqual(farm('a'));
    }));

    it('edge case 13: a 429 is retried like no network', fakeAsync(() => {
      openFresh();
      api.put.and.resolveTo(fail(429));
      changeLocally('a');
      tick(UPLOAD_DELAY_MS);
      expect(service.status()).toBe('offline');
      api.put.and.resolveTo(written(1));
      tick(RETRY_DELAYS_MS[0]);
      expect(service.status()).toBe('saved');
    }));

    it('edge case 3: a save over 256 KB is not sent', fakeAsync(() => {
      openFresh();
      writeJson(KEY, { version: 4, padding: 'x'.repeat(MAX_SAVE_BYTES) });
      service.localSaved(KEY);
      tick(UPLOAD_DELAY_MS);
      expect(api.put).not.toHaveBeenCalled();
      expect(service.status()).toBe('error');
    }));

    it('a save the server refuses (422) shows an error and waits for the next change', fakeAsync(() => {
      openFresh();
      api.put.and.resolveTo(fail(422, { error: 'unsupported_version' }));
      changeLocally('a');
      tick(UPLOAD_DELAY_MS);
      expect(service.status()).toBe('error');
      tick(UPLOAD_MAX_WAIT_MS);
      expect(api.put).toHaveBeenCalledTimes(1);
      api.put.and.resolveTo(written(1));
      changeLocally('b');
      tick(UPLOAD_DELAY_MS);
      expect(service.status()).toBe('saved');
    }));

    it('sends the last changes with keepalive when the page hides', fakeAsync(() => {
      openFresh();
      changeLocally('a');
      window.dispatchEvent(new Event('pagehide'));
      flushMicrotasks();
      expect(api.put).toHaveBeenCalledOnceWith('my-land', jasmine.anything(), null, jasmine.any(String), { keepalive: true });
      tick(UPLOAD_MAX_WAIT_MS);
      expect(api.put).toHaveBeenCalledTimes(1);
    }));

    it('edge case 9: a save too large for keepalive is not sent on hide, and is uploaded on the next opening', fakeAsync(() => {
      openFresh();
      writeJson(KEY, { version: 4, padding: 'x'.repeat(KEEPALIVE_MAX_BYTES) });
      service.localSaved(KEY);
      window.dispatchEvent(new Event('pagehide'));
      flushMicrotasks();
      expect(api.put).not.toHaveBeenCalled();
      expect(sync().dirty).toBeTrue();

      // The next page: a new service, the same storage.
      const next = TestBed.runInInjectionContext(() => new CloudSaveService());
      api.get.and.resolveTo(fail(404));
      void next.open(USER);
      flushMicrotasks();
      next.start(KEY);
      tick(0);
      expect(api.put).toHaveBeenCalledTimes(1);
      expect(sync().dirty).toBeFalse();
      next.close();
    }));

    it('nothing is sent on hide when nothing changed', fakeAsync(() => {
      openFresh();
      window.dispatchEvent(new Event('pagehide'));
      flushMicrotasks();
      expect(api.put).not.toHaveBeenCalled();
    }));

    it('edge case 14: flush sends a pending change at once and waits for it', fakeAsync(() => {
      openFresh();
      changeLocally('a');
      let done = false;
      void service.flush().then(() => (done = true));
      flushMicrotasks();
      expect(api.put).toHaveBeenCalledTimes(1);
      expect(done).toBeTrue();
      tick(UPLOAD_MAX_WAIT_MS);
      expect(api.put).toHaveBeenCalledTimes(1);
    }));

    it('stopping the game still sends a pending change', fakeAsync(() => {
      openFresh();
      changeLocally('a');
      service.stop();
      flushMicrotasks();
      expect(api.put).toHaveBeenCalledTimes(1);
    }));

    it("does not start for another save key than the opened player's", fakeAsync(() => {
      api.get.and.resolveTo(fail(404));
      void service.open(USER);
      flushMicrotasks();
      service.start('demo-farm:save');
      service.localSaved('demo-farm:save');
      tick(UPLOAD_MAX_WAIT_MS);
      expect(api.put).not.toHaveBeenCalled();
    }));
  });
});
