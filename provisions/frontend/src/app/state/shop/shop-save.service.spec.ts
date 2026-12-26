import { TestBed } from '@angular/core/testing';
import { readJson, writeJson } from '@settings/safe-storage';
import { AquacultureStore } from '../animals/aquaculture.store';
import { GAME_MODE } from '../game-mode';
import { GAME_STATE_PROVIDERS } from '../index';
import { LivestockStore } from '../animals/livestock.store';
import { PlayerStore } from '../player/player.store';
import { shopSaveKey } from '../player/save-keys';
import { SeaFarmStore } from '../animals/sea-farm.store';
import { ShopSaveService } from './shop-save.service';
import { OPEN_FIELD_MAP } from '../testing/game-mode.testing';

const KEY = 'rxf-015-spec:save';

function game(): { save: ShopSaveService; player: PlayerStore; world: AquacultureStore } {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [...GAME_STATE_PROVIDERS, { provide: GAME_MODE, useValue: { id: 'my-land', map: OPEN_FIELD_MAP, saveKey: KEY, devTools: false } }],
  });
  return { save: TestBed.inject(ShopSaveService), player: TestBed.inject(PlayerStore), world: TestBed.inject(AquacultureStore) };
}

describe('ShopSaveService', () => {
  beforeEach(() => localStorage.removeItem(shopSaveKey(KEY)));
  afterEach(() => localStorage.removeItem(shopSaveKey(KEY)));

  it('keeps coins, level, unlocks and plot states after the game restarts', () => {
    const first = game();
    first.save.start();
    first.player.update({ level: 10, xp: 40, silver: 9000 });
    expect(first.world.unlock('offshore').ok).toBeTrue();
    expect(first.world.stock('pond-1', 'tilapia').ok).toBeTrue();
    first.save.saveNow();
    first.save.stop();

    const data = readJson(shopSaveKey(KEY)) as Record<string, unknown>;
    expect(data['level']).toBe(10);
    expect((data['world'] as { unlocked: string[] }).unlocked).toEqual(['offshore']);

    const second = game();
    second.save.start();
    expect(second.player.state()).toEqual(jasmine.objectContaining({ level: 10, xp: 40, silver: 9000 - 5000 - 40 }));
    expect(second.world.isOpen('offshore')).toBeTrue();
    expect(second.world.plots('pond')()[0].species?.id).toBe('tilapia');
    second.save.stop();
  });

  it('keeps the Sea bay tiles, holding tank and inventory after the game restarts', () => {
    const first = game();
    const sea = TestBed.inject(SeaFarmStore);
    first.save.start();
    expect(sea.buyJuveniles('whiteleg_shrimp').ok).toBeTrue();
    expect(sea.stock(sea.tiles().findIndex((tile) => tile.built), 'whiteleg_shrimp', 30).ok).toBeTrue();
    first.save.saveNow();
    first.save.stop();

    const data = readJson(shopSaveKey(KEY)) as Record<string, unknown>;
    expect((data['sea'] as { version: number }).version).toBe(1);

    game().save.start();
    const again = TestBed.inject(SeaFarmStore);
    const stocked = again.tiles().find((tile) => tile.batch);
    expect(stocked?.species?.id).toBe('whiteleg_shrimp');
    expect(stocked?.count).toBe(30);
    expect(again.state().inventory['juvenile:whiteleg_shrimp']).toBe(20);
  });

  it('keeps the livestock after the game restarts', () => {
    const first = game();
    const livestock = TestBed.inject(LivestockStore);
    first.save.start();
    const hay = livestock.state().inventory['feed:hay'] ?? 0;
    expect(livestock.run({ kind: 'buySupply', supplyId: 'feed:hay', packs: 2 }).ok).toBeTrue();
    first.save.saveNow();
    first.save.stop();

    const data = readJson(shopSaveKey(KEY)) as Record<string, unknown>;
    expect((data['livestock'] as { version: number }).version).toBe(1);

    game().save.start();
    const again = TestBed.inject(LivestockStore);
    expect(again.state().inventory['feed:hay']).toBe(hay + 2 * again.config.supplies.find((supply) => supply.id === 'feed:hay')!.pack);
  });

  it('reads a wallet saved before the world map, keeping the level and a new world', () => {
    writeJson(shopSaveKey(KEY), { version: 1, silver: 77, gold: 3, items: {} });
    const { save, player, world } = game();
    const level = player.state().level;
    save.start();
    expect(player.state()).toEqual(jasmine.objectContaining({ silver: 77, gold: 3, level }));
    expect(world.isOpen('offshore')).toBeFalse();
    save.stop();
  });
});
