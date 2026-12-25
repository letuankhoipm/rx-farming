import { MAX_CATCH_UP_MS, TICK_MS } from '../../config/aquaculture.config';
import { SEA_FARM_CONFIG } from '../config/sea-farm.config';
import { FACTORY, LOCKED_TILE, MINUTE, newSea, T0, TILE, withBatch } from '../testing/sea-test-kit';
import { juvenileKey } from './sea-farm-actions';
import {
  buildAllSeaTiles,
  changeSeaBatch,
  cleanSeaWater,
  clearSeaTile,
  giveSeaItems,
  readyAllSeaBatches,
  rewindSeaFarm,
  SEA_DEV_BATCH_CHANGES,
  seaDevGifts,
} from './sea-farm-dev';
import { advanceSeaFarm } from './sea-farm-sim';

const CONFIG = SEA_FARM_CONFIG;
const change = (state: ReturnType<typeof newSea>, c: (typeof SEA_DEV_BATCH_CHANGES)[number], tile = TILE) => changeSeaBatch(state, tile, c, T0, CONFIG, FACTORY);

describe('sea farm dev tools', () => {
  describe('rewindSeaFarm', () => {
    it('moves every time of the state back by whole ticks, and leaves the input alone', () => {
      let state = withBatch(newSea(), TILE, 'mud_crab', { softUntil: T0 + MINUTE });
      state = { ...state, tank: { ...state.tank, lots: [{ id: 1, speciesId: 'mud_crab', count: 2, grade: 'A', harvestedAt: T0, freshness: 90 }] } };
      const before = structuredClone(state);
      const rewound = rewindSeaFarm(state, 10 * MINUTE + 1234);
      expect(state).toEqual(before);
      expect(rewound.updatedAt).toBe(T0 - 10 * MINUTE);
      expect(rewound.tiles[TILE].batch!.stockedAt).toBe(T0 - 10 * MINUTE);
      expect(rewound.tiles[TILE].batch!.fedAt).toBe(T0 - 10 * MINUTE);
      expect(rewound.tiles[TILE].batch!.softUntil).toBe(T0 - 9 * MINUTE);
      expect(rewound.tank.lots[0].harvestedAt).toBe(T0 - 10 * MINUTE);
    });

    it('keeps "no soft shell" (0) as it is', () => {
      const rewound = rewindSeaFarm(withBatch(newSea(), TILE, 'mud_crab'), 5 * MINUTE);
      expect(rewound.tiles[TILE].batch!.softUntil).toBe(0);
    });

    it('returns the same state for less than a tick, and skips at most MAX_CATCH_UP_MS', () => {
      const state = newSea();
      expect(rewindSeaFarm(state, TICK_MS - 1)).toBe(state);
      expect(rewindSeaFarm(state, -MINUTE)).toBe(state);
      expect(rewindSeaFarm(state, MAX_CATCH_UP_MS * 3).updatedAt).toBe(T0 - MAX_CATCH_UP_MS);
    });

    it('lets the farm run the skipped time when it is brought up to the clock', () => {
      const state = withBatch(newSea(), TILE, 'whiteleg_shrimp');
      const { state: later } = advanceSeaFarm(rewindSeaFarm(state, 5 * MINUTE), T0, CONFIG, FACTORY);
      expect(later.updatedAt).toBe(T0);
      expect(later.tiles[TILE].batch!.growth).toBeGreaterThan(0.1);
    });
  });

  describe('changeSeaBatch', () => {
    it('grows a batch up, healthy and fed', () => {
      const batch = change(withBatch(newSea(), TILE, 'whiteleg_shrimp', { growth: 0.2, hunger: 70, sick: true, health: 30 }), 'ready').tiles[TILE].batch!;
      expect(batch).toEqual(jasmine.objectContaining({ growth: 1, hunger: 0, sick: false, health: 80 }));
    });

    it('feeds a hungry batch and makes a fed one hungry', () => {
      const hungry = withBatch(newSea(), TILE, 'whiteleg_shrimp', { hunger: 90, fedAt: T0 - 20 * MINUTE });
      expect(change(hungry, 'fed').tiles[TILE].batch).toEqual(jasmine.objectContaining({ hunger: 0, fedAt: T0 }));
      const fed = withBatch(newSea(), TILE, 'whiteleg_shrimp');
      expect(FACTORY.create('whiteleg_shrimp')!.isHungry(change(fed, 'hungry').tiles[TILE].batch!, CONFIG.tuning)).toBeTrue();
    });

    it('cures a sick batch to full health and makes a healthy one sick', () => {
      expect(change(withBatch(newSea(), TILE, 'sea_bass', { sick: true, health: 20 }), 'healed').tiles[TILE].batch).toEqual(jasmine.objectContaining({ sick: false, health: 100 }));
      expect(change(withBatch(newSea(), TILE, 'sea_bass'), 'sick').tiles[TILE].batch!.sick).toBeTrue();
    });

    it('puts a crustacean right before its next molt, so the next tick molts it', () => {
      const state = change(withBatch(newSea(), TILE, 'whiteleg_shrimp', { molts: 1 }), 'molt');
      const points = (FACTORY.create('whiteleg_shrimp') as unknown as { moltPoints(): number[] }).moltPoints();
      expect(state.tiles[TILE].batch!.growth).toBeCloseTo(points[1], 2);
      expect(state.tiles[TILE].batch!.growth).toBeLessThan(points[1]);
      const { state: next, events } = advanceSeaFarm(state, T0 + TICK_MS, CONFIG, FACTORY);
      expect(next.tiles[TILE].batch!.molts).toBe(2);
      expect(events).toContain(jasmine.objectContaining({ type: 'molted', tile: TILE }));
    });

    it('changes nothing where the change does not apply', () => {
      const empty = newSea();
      for (const c of SEA_DEV_BATCH_CHANGES) expect(change(empty, c)).withContext(c).toBe(empty);
      const clams = withBatch(newSea(), TILE, 'hard_clam');
      expect(change(clams, 'fed')).toBe(clams);
      expect(change(clams, 'hungry')).toBe(clams);
      const fish = withBatch(newSea(), TILE, 'sea_bass');
      expect(change(fish, 'molt')).toBe(fish);
      const moltedOut = withBatch(newSea(), TILE, 'whiteleg_shrimp', { molts: 3 });
      expect(change(moltedOut, 'molt')).toBe(moltedOut);
      const sick = withBatch(newSea(), TILE, 'sea_bass', { sick: true });
      expect(change(sick, 'sick')).toBe(sick);
    });

    it('never changes the state it was given', () => {
      const state = withBatch(newSea(), TILE, 'whiteleg_shrimp', { growth: 0.3 });
      const before = structuredClone(state);
      for (const c of SEA_DEV_BATCH_CHANGES) change(state, c);
      expect(state).toEqual(before);
    });
  });

  describe('whole farm', () => {
    it('cleans the water of one tile or of all', () => {
      const dirty = { ...newSea(), tiles: newSea().tiles.map((tile) => ({ ...tile, cleanliness: 10, oxygen: 20 })) };
      const one = cleanSeaWater(dirty, TILE);
      expect(one.tiles[TILE]).toEqual(jasmine.objectContaining({ cleanliness: 100, oxygen: 100 }));
      expect(one.tiles[LOCKED_TILE].cleanliness).toBe(10);
      expect(cleanSeaWater(dirty, null).tiles.filter((tile) => tile.built).every((tile) => tile.cleanliness === 100 && tile.oxygen === 100)).toBeTrue();
      expect(cleanSeaWater(dirty, null).tiles[LOCKED_TILE].cleanliness).toBe(10);
    });

    it('returns the same state when nothing is to change', () => {
      const state = newSea();
      expect(cleanSeaWater(state, null)).toBe(state);
      expect(clearSeaTile(state, null)).toBe(state);
      expect(buildAllSeaTiles(buildAllSeaTiles(state))).toEqual(buildAllSeaTiles(state));
      const built = buildAllSeaTiles(state);
      expect(buildAllSeaTiles(built)).toBe(built);
      expect(giveSeaItems(state, { bad: 0 })).toBe(state);
    });

    it('empties one tile or all, and keeps their equipment', () => {
      let state = withBatch(withBatch(newSea(), TILE, 'sea_bass'), TILE + 1, 'hard_clam');
      state = { ...state, tiles: state.tiles.map((tile, i) => (i === TILE ? { ...tile, equipment: ['gear:aerator'] } : tile)) };
      const one = clearSeaTile(state, TILE);
      expect(one.tiles[TILE].batch).toBeNull();
      expect(one.tiles[TILE].equipment).toEqual(['gear:aerator']);
      expect(one.tiles[TILE + 1].batch).not.toBeNull();
      expect(clearSeaTile(state, null).tiles.every((tile) => tile.batch === null)).toBeTrue();
    });

    it('builds every tile, free', () => {
      expect(newSea().tiles[LOCKED_TILE].built).toBeFalse();
      expect(buildAllSeaTiles(newSea()).tiles.every((tile) => tile.built)).toBeTrue();
    });

    it('grows up every batch', () => {
      const state = readyAllSeaBatches(withBatch(withBatch(newSea(), TILE, 'sea_bass'), TILE + 1, 'mud_crab'), T0, CONFIG, FACTORY);
      expect(state.tiles.filter((tile) => tile.batch).map((tile) => tile.batch!.growth)).toEqual([1, 1]);
    });

    it('gives items, and ignores counts that are not whole and positive', () => {
      const state = giveSeaItems(newSea(), { [juvenileKey('mud_crab')]: 6, bad: -2, half: 1.5 });
      expect(state.inventory[juvenileKey('mud_crab')]).toBe(6);
      expect(state.inventory['bad']).toBeUndefined();
      expect(state.inventory['half']).toBeUndefined();
    });

    it('makes a gift of every species and every supply, in packs', () => {
      const gifts = seaDevGifts(CONFIG, FACTORY, 2);
      for (const model of FACTORY.all()) expect(gifts[juvenileKey(model.id)]).toBe(model.species.packSize * 2);
      for (const supply of CONFIG.supplies) expect(gifts[supply.id]).toBe(supply.pack * 2);
    });
  });
});
