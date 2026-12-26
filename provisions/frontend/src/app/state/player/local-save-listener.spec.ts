import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { readJson, removeKey } from '@settings/safe-storage';
import { FarmSaveService, SAVE_DELAY_MS } from '../farm/farm-save.service';
import { FARM } from '../farm/farm.token';
import { GAME_MODE, GameModeConfig } from '../game-mode';
import { GAME_STATE_PROVIDERS } from '../index';
import { LOCAL_SAVE_LISTENER, LocalSaveListener } from './local-save-listener';
import { PlayerStore } from './player.store';
import { shopSaveKey } from './save-keys';
import { ShopSaveService } from '../shop/shop-save.service';
import { OPEN_FIELD_MAP } from '../testing/game-mode.testing';

const KEY = 'spec-listener:save';
const MODE: GameModeConfig = { id: 'my-land', map: OPEN_FIELD_MAP, saveKey: KEY, devTools: false };

describe('local saves and their listener (RXF-012)', () => {
  let listener: jasmine.SpyObj<LocalSaveListener>;

  beforeEach(() => {
    removeKey(KEY);
    removeKey(shopSaveKey(KEY));
    listener = jasmine.createSpyObj<LocalSaveListener>('LocalSaveListener', ['localSaved']);
    TestBed.configureTestingModule({
      providers: [
        ...GAME_STATE_PROVIDERS,
        { provide: GAME_MODE, useValue: MODE },
        { provide: LOCAL_SAVE_LISTENER, useValue: listener },
      ],
    });
  });

  afterEach(() => {
    TestBed.inject(FarmSaveService).stop();
    TestBed.inject(ShopSaveService).stop();
    removeKey(KEY);
    removeKey(shopSaveKey(KEY));
  });

  it('the farm save tells the listener after a change was written', fakeAsync(() => {
    const save = TestBed.inject(FarmSaveService);
    const farm = TestBed.inject(FARM);
    save.start();
    farm.bus.emit({ type: 'TileTilled', x: 0, y: 0 });
    tick(SAVE_DELAY_MS);
    expect(readJson(KEY)).not.toBeNull();
    expect(listener.localSaved).toHaveBeenCalledOnceWith(KEY);
  }));

  it('the farm save does not tell the listener when the page hides without a change', () => {
    TestBed.inject(FarmSaveService).start();
    window.dispatchEvent(new Event('pagehide'));
    expect(readJson(KEY)).not.toBeNull();
    expect(listener.localSaved).not.toHaveBeenCalled();
  });

  it('the shop save tells the listener under the farm key after a change', fakeAsync(() => {
    const save = TestBed.inject(ShopSaveService);
    save.start();
    TestBed.tick();
    TestBed.inject(PlayerStore).earn('silver', 5);
    TestBed.tick();
    tick(500);
    expect(readJson(shopSaveKey(KEY))).not.toBeNull();
    expect(listener.localSaved).toHaveBeenCalledOnceWith(KEY);
  }));
});
