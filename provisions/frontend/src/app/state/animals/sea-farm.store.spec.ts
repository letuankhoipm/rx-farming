import { NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { buildAllSeaTiles, changeSeaBatch, juvenileKey, SeaEvent, tileIndex } from '@aquaculture/index';
import { AQUA_CLOCK, AQUA_SEED } from './aquaculture.store';
import { PlayerStore } from '../player/player.store';
import { SeaFarmStore } from './sea-farm.store';

const MINUTE = 60_000;
const T0 = 1_700_000_000_000;

describe('SeaFarmStore', () => {
  let now: number;
  let store: SeaFarmStore;
  let player: PlayerStore;
  let tile: number;

  function make(): SeaFarmStore {
    return TestBed.inject(SeaFarmStore);
  }

  /** Plays a tile the way a player would, a minute at a time, until it is ready; returns what happened on the way. */
  function tend(index: number, maxMinutes = 120): SeaEvent[] {
    const seen: SeaEvent[] = [];
    let lastBatch = store.events().id;
    for (let minute = 0; minute < maxMinutes && !store.tile(index)?.ready; minute++) {
      now += MINUTE;
      store.tick();
      if (store.events().id !== lastBatch) {
        lastBatch = store.events().id;
        seen.push(...store.events().events);
      }
      const view = store.tile(index)!;
      if (!view.batch) break;
      if (view.allows.treat) {
        if (store.suppliesOf('medicine')[0].owned === 0) store.buySupply('med:probiotic');
        expect(store.treat(index).ok).toBeTrue();
      }
      if (view.allows.feed) {
        if (view.feedOwned < view.feedUnits) store.buySupply(view.feed!.id, 2);
        expect(store.feed(index).ok).toBeTrue();
      }
      if (view.water.cleanliness < 80) expect(store.clean(index).ok).toBeTrue();
    }
    return seen;
  }

  beforeEach(() => {
    now = T0;
    TestBed.configureTestingModule({
      providers: [PlayerStore, SeaFarmStore, { provide: AQUA_CLOCK, useValue: () => now }, { provide: AQUA_SEED, useValue: () => 1 }],
    });
    store = make();
    player = TestBed.inject(PlayerStore);
    player.update({ level: 5, xp: 0, xpToNext: 500, silver: 5000 });
    tile = tileIndex(store.config, 1, 1);
  });

  afterEach(() => store.stop());

  it('lists every Sea Bay species with its level as level unlocks', () => {
    expect(store.levelUnlocks()).toEqual(store.factory.allSpecies().map((species) => ({ kind: 'seafood', id: species.id, name: species.name, level: species.unlockLevel })));
  });

  it('starts with six empty tiles built, the starter supplies and the smallest holding tank', () => {
    expect(store.tiles().length).toBe(24);
    expect(store.tiles().filter((view) => view.status === 'empty').length).toBe(6);
    expect(store.tiles().filter((view) => view.status === 'locked').length).toBe(18);
    expect(store.suppliesOf('feed').map((entry) => entry.owned)).toEqual([20, 0, 10]);
    expect(store.tank()).toEqual(jasmine.objectContaining({ level: 0, capacity: 40, used: 0, lots: [], next: { capacity: 90, cost: 400 } }));
    expect(store.inventoryCount()).toBe(30);
  });

  it('pays with the player coins, and a refused action takes nothing and changes nothing', () => {
    expect(store.buyJuveniles('whiteleg_shrimp').ok).toBeTrue();
    expect(player.state().silver).toBe(5000 - 50);
    const revision = store.revision();
    player.update({ silver: 10 });
    expect(store.buyJuveniles('mud_crab')).toEqual({ ok: false, error: { code: 'coins', need: 62 } });
    expect(store.build(tileIndex(store.config, 4, 1))).toEqual({ ok: false, error: { code: 'coins', need: 190 } });
    expect(player.state().silver).toBe(10);
    expect(store.revision()).toBe(revision);
    expect(store.buyJuveniles('blue_crab')).toEqual({ ok: false, error: { code: 'level', need: 6 } });
  });

  it('offers every species with what is unlocked at the player level, the juveniles owned and the pack price', () => {
    const offers = store.offers();
    expect(offers.length).toBe(10);
    const shrimp = offers.find((offer) => offer.species.id === 'whiteleg_shrimp')!;
    expect(shrimp).toEqual(jasmine.objectContaining({ unlocked: true, owned: 0, packCost: 50, maxStock: 75 }));
    expect(offers.find((offer) => offer.species.id === 'reef_squid')?.unlocked).toBeFalse();
  });

  it('runs the full shrimp cycle: stock, feed, grow, molt, harvest, hold, sell', () => {
    store.buyJuveniles('whiteleg_shrimp');
    expect(store.stock(tile, 'whiteleg_shrimp', 50).ok).toBeTrue();
    expect(store.tile(tile)?.status).toBe('growing');
    const events = tend(tile);
    const view = store.tile(tile)!;
    expect(view.status).toBe('ready');
    expect(view.details.molts).toBe(3);
    expect(events.filter((event) => event.type === 'molted').length).toBe(3);
    expect(events.some((event) => event.type === 'ready')).toBeTrue();
    expect(['L', 'M', 'S']).toContain(view.grade!);

    const count = view.model!.harvestUnits(view.batch!);
    expect(store.harvest(tile).ok).toBeTrue();
    expect(store.tile(tile)?.status).toBe('empty');
    expect(player.state().xp).toBe(20);
    expect(store.tank().used).toBe(count);
    const lot = store.tank().lots[0];
    expect(lot.lot).toEqual(jasmine.objectContaining({ speciesId: 'whiteleg_shrimp', count, freshness: 100 }));

    const silver = player.state().silver;
    expect(store.sellLot(lot.lot.id).ok).toBeTrue();
    expect(player.state().silver).toBe(silver + lot.value);
    expect(store.tank().lots).toEqual([]);
  });

  it('runs the full crab cycle with a shelter: stock, feed, grow, molt, harvest, hold, sell', () => {
    player.update({ level: 5 });
    store.buyJuveniles('mud_crab');
    store.buySupply('gear:shelter');
    expect(store.install(tile, 'shelter').ok).toBeTrue();
    expect(store.stock(tile, 'mud_crab', 6).ok).toBeTrue();
    const events = tend(tile, 180);
    const view = store.tile(tile)!;
    expect(view.status).toBe('ready');
    expect(view.sheltered).toBeTrue();
    expect(events.filter((event) => event.type === 'molted').length).toBe(4);
    expect(view.details.meat).toBeGreaterThan(25);
    expect(['premium', 'standard', 'watery']).toContain(view.grade!);

    expect(store.harvest(tile).ok).toBeTrue();
    expect(store.tile(tile)?.equipment.map((gear) => gear.id)).toEqual(['gear:shelter']);
    const value = store.tank().value;
    const silver = player.state().silver;
    expect(store.sellAll().ok).toBeTrue();
    expect(player.state().silver).toBe(silver + value);
  });

  it('shows the same state for a tile everywhere it is read', () => {
    store.buyJuveniles('whiteleg_shrimp');
    store.stock(tile, 'whiteleg_shrimp', 40);
    now += 7 * MINUTE;
    store.tick();
    const fromGrid = store.tiles()[tile];
    const fromView = store.tile(tile)!;
    expect(fromView).toBe(fromGrid);
    expect(fromGrid.status).toBe('hungry');
    expect(fromGrid.hungry).toBeTrue();
    expect(fromGrid.allows).toEqual({ stock: false, feed: true, harvest: false, clean: true, treat: false, shelter: true, aerator: true });
  });

  it('keeps growth, the holding tank and the inventory after a restart, and runs the time the game was closed', () => {
    store.buyJuveniles('whiteleg_shrimp');
    store.stock(tile, 'whiteleg_shrimp', 50);
    store.buySupply('feed:fish_pellet');
    const saved = JSON.parse(JSON.stringify(store.toSave()));
    const before = store.tile(tile)!.growth;

    now += 3 * MINUTE;
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [PlayerStore, SeaFarmStore, { provide: AQUA_CLOCK, useValue: () => now }, { provide: AQUA_SEED, useValue: () => 99 }],
    });
    const next = make();
    expect(next.restore(saved)).toBeTrue();
    expect(next.state().seed).toBe(1);
    expect(next.tile(tile)!.growth).toBeGreaterThan(before);
    expect(next.state().inventory[juvenileKey('whiteleg_shrimp')] ?? 0).toBe(0);
    expect(next.suppliesOf('feed').find((entry) => entry.supply.id === 'feed:fish_pellet')?.owned).toBe(20);

    store.tick();
    expect(next.state()).toEqual(store.state());
    next.stop();
  });

  it('treats a missing or broken save as a new game', () => {
    expect(store.restore(undefined)).toBeFalse();
    expect(store.restore({ version: 9 })).toBeFalse();
    expect(store.tiles().filter((view) => view.built).length).toBe(6);
  });

  it('runs the clock outside Angular and stops it', () => {
    const zone = TestBed.inject(NgZone);
    const outside = spyOn(zone, 'runOutsideAngular').and.callThrough();
    store.start();
    store.start();
    expect(outside).toHaveBeenCalledTimes(1);
    store.stop();
  });

  it('bumps the revision on actions only, not on time', () => {
    const revision = store.revision();
    now += 10 * MINUTE;
    store.tick();
    expect(store.revision()).toBe(revision);
    store.buySupply('feed:trash_fish');
    expect(store.revision()).toBe(revision + 1);
  });

  describe('dev tools', () => {
    it('applies a cheat free, and saves only when something changed', () => {
      const silver = player.state().silver;
      const revision = store.revision();
      expect(store.devApply((state) => buildAllSeaTiles(state))).toBeTrue();
      expect(store.tiles().every((view) => view.built)).toBeTrue();
      expect(player.state().silver).toBe(silver);
      expect(store.revision()).toBe(revision + 1);
      expect(store.devApply((state) => state)).toBeFalse();
      expect(store.revision()).toBe(revision + 1);
    });

    it('brings the farm up to the clock before a cheat, and hands it the time', () => {
      store.buyJuveniles('whiteleg_shrimp');
      store.stock(tile, 'whiteleg_shrimp', 50);
      now += MINUTE;
      let seen = 0;
      store.devApply((state, at) => {
        seen = at;
        return changeSeaBatch(state, tile, 'ready', at, store.config, store.factory);
      });
      expect(seen).toBe(T0 + MINUTE);
      expect(store.state().updatedAt).toBe(T0 + MINUTE);
      expect(store.tile(tile)!.ready).toBeTrue();
    });

    it('skips time: the farm runs it, the clock stays, what happened is told, and it is saved', () => {
      store.buyJuveniles('whiteleg_shrimp');
      store.stock(tile, 'whiteleg_shrimp', 50);
      const revision = store.revision();
      const events = store.events().id;
      store.devSkip(30 * MINUTE);
      expect(store.state().updatedAt).toBe(T0);
      expect(store.tile(tile)!.growth).toBeGreaterThan(0.1);
      expect(store.events().id).toBeGreaterThan(events);
      expect(store.revision()).toBe(revision + 1);
    });

    it('starts a new sea farm on reset', () => {
      store.devApply((state) => buildAllSeaTiles(state));
      store.devReset();
      expect(store.tiles().filter((view) => view.status === 'empty').length).toBe(6);
      expect(store.inventoryCount()).toBe(30);
    });
  });

  it('shows the weather of the bay, holds one for the dev tools and keeps it in the save', () => {
    expect(store.weather().now).toBe('clear');
    expect(store.weather().changesAt).toBeGreaterThan(now);
    const revision = store.revision();
    const seen = store.weather();
    now += 5_000;
    store.tick();
    expect(store.weather()).toBe(seen);
    expect(store.devForceWeather('rain')).toBeTrue();
    expect(store.revision()).toBe(revision + 1);
    expect(store.devForceWeather('rain')).toBeFalse();
    expect(store.weather()).toEqual(jasmine.objectContaining({ now: 'rain', forced: true }));
    const saved = JSON.parse(JSON.stringify(store.toSave()));
    store.devReset();
    expect(store.weather().now).toBe('clear');
    expect(store.restore(saved)).toBeTrue();
    expect(store.weather().now).toBe('rain');
  });
});
