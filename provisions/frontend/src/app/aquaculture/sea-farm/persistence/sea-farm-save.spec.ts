import { SEA_FARM_CONFIG } from '../config/sea-farm.config';
import { createSeaFarmState } from '../logic/sea-farm-sim';
import { FACTORY, MINUTE, newSea, SEED, T0, TILE, withBatch } from '../testing/sea-test-kit';
import { repairSeaFarmState } from './sea-farm-save';

describe('sea farm save', () => {
  it('puts a good save back unchanged', () => {
    const state = withBatch(newSea(), TILE, 'mud_crab', { growth: 0.4, molts: 1, hunger: 30 }, 5);
    state.tank = { level: 1, lots: [{ id: 3, speciesId: 'mud_crab', count: 2, grade: 'premium', harvestedAt: T0, freshness: 80 }], nextLotId: 4 };
    const saved = JSON.parse(JSON.stringify(state));
    expect(repairSeaFarmState(saved, SEA_FARM_CONFIG, FACTORY, T0, 99)).toEqual(state);
  });

  it('gives a new game for anything that is not a save of this version', () => {
    const fresh = createSeaFarmState(SEA_FARM_CONFIG, T0, 5);
    expect(repairSeaFarmState(null, SEA_FARM_CONFIG, FACTORY, T0, 5)).toEqual(fresh);
    expect(repairSeaFarmState({ version: 2 }, SEA_FARM_CONFIG, FACTORY, T0, 5)).toEqual(fresh);
    expect(repairSeaFarmState('nope', SEA_FARM_CONFIG, FACTORY, T0, 5)).toEqual(fresh);
  });

  it('repairs a save with unknown species or items, bad numbers, missing or extra tiles', () => {
    const save = JSON.parse(JSON.stringify(newSea())) as Record<string, any>;
    save['seed'] = 'x';
    save['updatedAt'] = T0 + 60 * MINUTE;
    save['tiles'][TILE] = { built: true, cleanliness: 400, oxygen: 'lots', equipment: ['gear:shelter', 'gear:shelter', 'gear:rocket'], batch: { speciesId: 'whale', count: 5 } };
    save['tiles'][2] = { built: true, batch: { speciesId: 'whiteleg_shrimp', count: 500, growth: 3, health: -4, hunger: 'x', sick: 'yes', traits: { quality: 'good', size: 9 } } };
    save['tiles'][23] = 'broken';
    save['tiles'].push({ built: true });
    save['inventory'] = { 'feed:shrimp_pellet': 2.5, 'feed:trash_fish': 4, 'juvenile:mud_crab': 6, 'juvenile:whale': 3, gold: 9 };
    save['tank'] = {
      level: 9,
      nextLotId: 'x',
      lots: [
        { id: 4, speciesId: 'mud_crab', count: 2, grade: 'mythic', harvestedAt: T0, freshness: 150 },
        { id: 4, speciesId: 'mud_crab', count: 2, grade: 'premium', harvestedAt: T0, freshness: 50 },
        { id: 5, speciesId: 'whale', count: 1, grade: 'A', harvestedAt: T0, freshness: 50 },
        { id: 6, speciesId: 'mud_crab', count: 0, grade: 'A', harvestedAt: T0, freshness: 50 },
      ],
    };
    const repaired = repairSeaFarmState(save, SEA_FARM_CONFIG, FACTORY, T0, SEED);
    expect(repaired.seed).toBe(SEED);
    expect(repaired.updatedAt).toBe(T0);
    expect(repaired.tiles.length).toBe(24);
    expect(repaired.tiles[TILE]).toEqual({ built: true, batch: null, cleanliness: 100, oxygen: 100, equipment: ['gear:shelter'] });
    expect(repaired.tiles[2].batch).toEqual(jasmine.objectContaining({ speciesId: 'whiteleg_shrimp', count: 75, growth: 1, health: 0, hunger: 0, sick: false }));
    expect(repaired.tiles[2].batch?.traits).toEqual({ quality: 80, size: 9 });
    expect(repaired.tiles[23]).toEqual({ built: false, batch: null, cleanliness: 100, oxygen: 100, equipment: [] });
    expect(repaired.inventory).toEqual({ 'feed:trash_fish': 4, 'juvenile:mud_crab': 6 });
    expect(repaired.tank).toEqual({ level: 3, lots: [{ id: 4, speciesId: 'mud_crab', count: 2, grade: 'B', harvestedAt: T0, freshness: 100 }], nextLotId: 5 });
  });
});
