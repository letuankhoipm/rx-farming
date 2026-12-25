import { MAX_CATCH_UP_MS } from '../../config/aquaculture.config';
import { SEA_FARM_CONFIG } from '../config/sea-farm.config';
import { repairSeaFarmState } from '../persistence/sea-farm-save';
import { calmConfig, FACTORY, LOCKED_TILE, MINUTE, newSea, SEED, T0, TILE, withBatch } from '../testing/sea-test-kit';
import { advanceSeaFarm, createSeaFarmState, gearEffects, seaWaterAt, tileIndex } from './sea-farm-sim';
import { SeaFarmState } from '../model/sea-farm.types';
import { SeafoodCatalog } from '../seafood/seafood-catalog';

const calm = calmConfig();

function feedEvery(state: SeaFarmState, tile: number, until: number, everyMs: number, config = calm): SeaFarmState {
  let next = state;
  for (let t = T0 + everyMs; t <= until; t += everyMs) {
    next = advanceSeaFarm(next, t, config, FACTORY).state;
    const batch = next.tiles[tile].batch;
    if (batch) next.tiles[tile].batch = { ...batch, hunger: 0, fedAt: t };
  }
  return next;
}

describe('sea farm simulation', () => {
  it('starts with the starter tiles built and empty, the starter supplies and the smallest tank', () => {
    const state = newSea();
    expect(state.tiles.length).toBe(24);
    expect(state.tiles.filter((tile) => tile.built).length).toBe(6);
    expect(state.tiles[TILE]).toEqual({ built: true, batch: null, cleanliness: 100, oxygen: 100, equipment: [] });
    expect(state.tiles[LOCKED_TILE].built).toBeFalse();
    expect(state.inventory).toEqual(SEA_FARM_CONFIG.starterInventory);
    expect(state.tank).toEqual({ level: 0, lots: [], nextLotId: 1 });
  });

  it('gives each tile the bay fixed salinity and warmth, and its own oxygen and cleanliness', () => {
    const state = newSea();
    state.tiles[TILE].oxygen = 70;
    const water = seaWaterAt(SEA_FARM_CONFIG, state.tiles[TILE], 10 * MINUTE);
    expect(water.salinity).toBe(SEA_FARM_CONFIG.salinity);
    expect(seaWaterAt(SEA_FARM_CONFIG, state.tiles[TILE], 37 * MINUTE).salinity).toBe(SEA_FARM_CONFIG.salinity);
    expect(water.oxygen).toBe(70);
    expect(water.temperature).toBeGreaterThan(24);
  });

  it('holds the bay at a salinity inside the ideal band of every species', () => {
    for (const species of new SeafoodCatalog().all()) {
      const [low, high] = species.idealSalinity;
      expect(SEA_FARM_CONFIG.salinity).withContext(species.id).toBeGreaterThanOrEqual(low);
      expect(SEA_FARM_CONFIG.salinity).withContext(species.id).toBeLessThanOrEqual(high);
    }
  });

  it('fouls a stocked tile and lets an empty one clean itself', () => {
    let state = withBatch(newSea(), TILE, 'sea_bass');
    state.tiles[tileIndex(SEA_FARM_CONFIG, 2, 1)].cleanliness = 50;
    state = advanceSeaFarm(state, T0 + 5 * MINUTE, calm, FACTORY).state;
    expect(state.tiles[TILE].cleanliness).toBeLessThan(100);
    expect(state.tiles[tileIndex(SEA_FARM_CONFIG, 2, 1)].cleanliness).toBeCloseTo(65, 5);
  });

  it('keeps the oxygen of a crowded tile up with an aerator', () => {
    const crowded = withBatch(newSea(), TILE, 'whiteleg_shrimp', { growth: 0.9 }, 75);
    const aerated = structuredClone(crowded);
    aerated.tiles[TILE].equipment = ['gear:aerator'];
    expect(gearEffects(SEA_FARM_CONFIG, aerated.tiles[TILE]).has('aerator')).toBeTrue();
    const a = advanceSeaFarm(crowded, T0 + 10 * MINUTE, calm, FACTORY).state.tiles[TILE].oxygen;
    const b = advanceSeaFarm(aerated, T0 + 10 * MINUTE, calm, FACTORY).state.tiles[TILE].oxygen;
    expect(a).toBeLessThan(100);
    expect(b).toBeGreaterThan(a);
  });

  it('grows a fed batch to ready, with a ready event, and molts on the way', () => {
    const state = withBatch(newSea(), TILE, 'whiteleg_shrimp', {}, 40);
    let molts = 0;
    let ready = false;
    let next = state;
    for (let t = T0 + 2 * MINUTE; t <= T0 + 30 * MINUTE; t += 2 * MINUTE) {
      const { state: later, events } = advanceSeaFarm(next, t, calm, FACTORY);
      molts += events.filter((event) => event.type === 'molted').length;
      ready ||= events.some((event) => event.type === 'ready' && event.tile === TILE);
      next = later;
      next.tiles[TILE].cleanliness = 100;
      if (next.tiles[TILE].batch) next.tiles[TILE].batch = { ...next.tiles[TILE].batch!, hunger: 0 };
    }
    expect(next.tiles[TILE].batch?.growth).toBe(1);
    expect(ready).toBeTrue();
    expect(molts).toBe(3);
  });

  it('stops a hungry batch from growing (unfed, growth stops at the feeding interval)', () => {
    const state = withBatch(newSea(), TILE, 'whiteleg_shrimp');
    const after4 = advanceSeaFarm(state, T0 + 4 * MINUTE, calm, FACTORY);
    const after10 = advanceSeaFarm(after4.state, T0 + 10 * MINUTE, calm, FACTORY).state;
    expect(after4.events.some((event) => event.type === 'hungry')).toBeTrue();
    expect(after10.tiles[TILE].batch?.growth).toBe(after4.state.tiles[TILE].batch?.growth);
  });

  it('loses a batch that starves to death, and empties its tile', () => {
    const state = withBatch(newSea(), TILE, 'sea_bass', { health: 2, hunger: 100 });
    const { state: later, events } = advanceSeaFarm(state, T0 + 5 * MINUTE, calm, FACTORY);
    expect(later.tiles[TILE].batch).toBeNull();
    expect(events).toContain({ type: 'batchLost', tile: TILE, speciesId: 'sea_bass' });
  });

  it('takes freshness off the produce in the holding tank, and loses a lot at 0', () => {
    const state = newSea();
    state.tank.lots = [
      { id: 1, speciesId: 'whiteleg_shrimp', count: 10, grade: 'L', harvestedAt: T0, freshness: 100 },
      { id: 2, speciesId: 'mud_crab', count: 2, grade: 'premium', harvestedAt: T0, freshness: 1 },
    ];
    const { state: later, events } = advanceSeaFarm(state, T0 + 10 * MINUTE, calm, FACTORY);
    expect(later.tank.lots.map((lot) => lot.id)).toEqual([1]);
    expect(later.tank.lots[0].freshness).toBeCloseTo(95, 5);
    expect(events).toContain({ type: 'spoiled', lotId: 2, speciesId: 'mud_crab' });
  });

  it('keeps produce fresher in a bigger tank', () => {
    const state = newSea();
    state.tank.lots = [{ id: 1, speciesId: 'whiteleg_shrimp', count: 10, grade: 'L', harvestedAt: T0, freshness: 100 }];
    const big = structuredClone(state);
    big.tank.level = 3;
    expect(advanceSeaFarm(big, T0 + 10 * MINUTE, calm, FACTORY).state.tank.lots[0].freshness).toBeCloseTo(98, 5);
  });

  it('grows a game left open and a save brought up to the same time the same way (growth, tank and inventory continue offline)', () => {
    let state = withBatch(newSea(), TILE, 'whiteleg_shrimp', {}, 70);
    state = withBatch(state, tileIndex(SEA_FARM_CONFIG, 2, 1), 'mud_crab', {}, 9);
    state = withBatch(state, tileIndex(SEA_FARM_CONFIG, 3, 1), 'hard_clam');
    state.tiles[tileIndex(SEA_FARM_CONFIG, 2, 1)].equipment = ['gear:shelter'];
    state.tank = { level: 0, lots: [{ id: 1, speciesId: 'mud_crab', count: 3, grade: 'standard', harvestedAt: T0, freshness: 90 }], nextLotId: 2 };
    state = { ...state, inventory: { ...state.inventory, 'juvenile:mud_crab': 4 } };
    const end = T0 + 3 * 60 * MINUTE;

    let open = state;
    for (let t = T0; t <= end; t += 7_000) open = advanceSeaFarm(open, t, SEA_FARM_CONFIG, FACTORY).state;
    open = advanceSeaFarm(open, end, SEA_FARM_CONFIG, FACTORY).state;

    const at = T0 + 47 * MINUTE + 3_000;
    const mid = advanceSeaFarm(state, at, SEA_FARM_CONFIG, FACTORY).state;
    const saved = repairSeaFarmState(JSON.parse(JSON.stringify(mid)), SEA_FARM_CONFIG, FACTORY, at, 999);
    const offline = advanceSeaFarm(saved, end, SEA_FARM_CONFIG, FACTORY).state;

    expect(offline).toEqual(open);
    expect(offline.inventory['juvenile:mud_crab']).toBe(4);
    expect(offline.tiles[tileIndex(SEA_FARM_CONFIG, 3, 1)].batch?.growth).toBe(1);
  });

  it('brings at most the catch-up limit up to date (7 days in the game)', () => {
    expect(MAX_CATCH_UP_MS).toBe(7 * 24 * 60 * MINUTE);
    const state = withBatch(newSea(), TILE, 'hard_clam');
    const later = advanceSeaFarm(state, T0 + 30 * 24 * 60 * MINUTE, calm, FACTORY, 10 * MINUTE).state;
    expect(later.updatedAt).toBe(T0 + 30 * 24 * 60 * MINUTE);
    // Clams take 20 minutes: only the last 10 were run.
    expect(later.tiles[TILE].batch?.growth).toBeCloseTo(0.5, 5);
  });

  it('returns the same state when no tick is due', () => {
    const state = createSeaFarmState(SEA_FARM_CONFIG, T0, SEED);
    expect(advanceSeaFarm(state, T0 + 1_000, SEA_FARM_CONFIG, FACTORY).state).toBe(state);
  });

  it('feeds through a helper the same way the store does', () => {
    const fed = feedEvery(withBatch(newSea(), TILE, 'sea_bass'), TILE, T0 + 12 * MINUTE, 3 * MINUTE);
    expect(fed.tiles[TILE].batch?.growth).toBeGreaterThan(0.4);
  });
});
