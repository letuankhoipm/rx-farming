import { SEA_FARM_CONFIG } from '../config/sea-farm.config';
import { code, FACTORY, LOCKED_TILE, MINUTE, newSea, ok, seaCtx, T0, TILE, withBatch, withItems } from '../testing/sea-test-kit';
import {
  itemSellValue,
  itemUnitPrice,
  juvenileKey,
  lotUnitPrice,
  runSeaAction,
  seaTileStatus,
  tankCapacity,
  tankUsed,
  tileAllows,
  tileBuildCost,
} from './sea-farm-actions';
import { tileIndex } from './sea-farm-sim';
import { SeaFarmState } from '../model/sea-farm.types';

const SHRIMP = juvenileKey('whiteleg_shrimp');

function withLots(state: SeaFarmState, count: number, freshness = 100): SeaFarmState {
  return { ...state, tank: { level: 0, lots: [{ id: 1, speciesId: 'whiteleg_shrimp', count, grade: 'M', harvestedAt: T0, freshness }], nextLotId: 2 } };
}

describe('sea farm actions', () => {
  describe('shop', () => {
    it('buys juveniles in packs for the seed cost of each', () => {
      const result = ok(runSeaAction(newSea(), { kind: 'buyJuveniles', speciesId: 'whiteleg_shrimp', packs: 2 }, seaCtx()));
      expect(result.cost).toBe(100);
      expect(result.state.inventory[SHRIMP]).toBe(100);
    });

    it('refuses juveniles above the player level, without the coins or in a bad quantity, and takes nothing', () => {
      const state = newSea();
      expect(runSeaAction(state, { kind: 'buyJuveniles', speciesId: 'mud_crab', packs: 1 }, seaCtx(T0, 1000, 2))).toEqual({ ok: false, error: { code: 'level', need: 3 } });
      expect(runSeaAction(state, { kind: 'buyJuveniles', speciesId: 'mud_crab', packs: 1 }, seaCtx(T0, 50))).toEqual({ ok: false, error: { code: 'coins', need: 22 } });
      expect(code(runSeaAction(state, { kind: 'buyJuveniles', speciesId: 'mud_crab', packs: 0 }, seaCtx()))).toBe('quantity');
      expect(code(runSeaAction(state, { kind: 'buyJuveniles', speciesId: 'whale', packs: 1 }, seaCtx()))).toBe('unknownSpecies');
    });

    it('buys feed, medicine and equipment in packs', () => {
      const result = ok(runSeaAction(newSea(), { kind: 'buySupply', supplyId: 'feed:trash_fish', packs: 2 }, seaCtx()));
      expect(result.cost).toBe(30);
      expect(result.state.inventory['feed:trash_fish']).toBe(10 + 20);
      expect(code(runSeaAction(newSea(), { kind: 'buySupply', supplyId: 'feed:gold', packs: 1 }, seaCtx()))).toBe('unknownSupply');
      expect(code(runSeaAction(newSea(), { kind: 'buySupply', supplyId: 'gear:aerator', packs: 1 }, seaCtx(T0, 100)))).toBe('coins');
    });
  });

  describe('tiles', () => {
    it('builds tiles, each one costing more than the last', () => {
      expect(tileBuildCost(SEA_FARM_CONFIG, newSea())).toBe(200);
      const first = ok(runSeaAction(newSea(), { kind: 'build', index: LOCKED_TILE }, seaCtx()));
      expect(first.cost).toBe(200);
      expect(tileBuildCost(SEA_FARM_CONFIG, first.state)).toBe(300);
      expect(code(runSeaAction(first.state, { kind: 'build', index: LOCKED_TILE }, seaCtx()))).toBe('alreadyBuilt');
      expect(code(runSeaAction(newSea(), { kind: 'build', index: 99 }, seaCtx()))).toBe('unknownTile');
      expect(code(runSeaAction(newSea(), { kind: 'build', index: LOCKED_TILE }, seaCtx(T0, 10)))).toBe('coins');
    });

    it('stocks juveniles from the inventory into an empty tile; they come fed', () => {
      const state = withItems(newSea(), { [SHRIMP]: 60 });
      const result = ok(runSeaAction(state, { kind: 'stock', index: TILE, speciesId: 'whiteleg_shrimp', count: 50 }, seaCtx()));
      expect(result.state.inventory[SHRIMP]).toBe(10);
      expect(result.state.tiles[TILE].batch).toEqual(jasmine.objectContaining({ speciesId: 'whiteleg_shrimp', count: 50, stocked: 50, growth: 0, hunger: 0 }));
      expect(code(runSeaAction(result.state, { kind: 'stock', index: TILE, speciesId: 'whiteleg_shrimp', count: 5 }, seaCtx()))).toBe('occupied');
    });

    it('refuses to stock without juveniles, on a tile not built, over the density, or above the level, and takes nothing', () => {
      const state = withItems(newSea(), { [SHRIMP]: 100, [juvenileKey('mud_crab')]: 6 });
      expect(runSeaAction(withItems(newSea(), { [SHRIMP]: 10 }), { kind: 'stock', index: TILE, speciesId: 'whiteleg_shrimp', count: 50 }, seaCtx())).toEqual({ ok: false, error: { code: 'noJuveniles', need: 40 } });
      expect(code(runSeaAction(state, { kind: 'stock', index: LOCKED_TILE, speciesId: 'whiteleg_shrimp', count: 10 }, seaCtx()))).toBe('notBuilt');
      expect(runSeaAction(state, { kind: 'stock', index: TILE, speciesId: 'whiteleg_shrimp', count: 76 }, seaCtx())).toEqual({ ok: false, error: { code: 'quantity', need: 75 } });
      expect(code(runSeaAction(state, { kind: 'stock', index: TILE, speciesId: 'whiteleg_shrimp', count: 0 }, seaCtx()))).toBe('quantity');
      expect(code(runSeaAction(state, { kind: 'stock', index: TILE, speciesId: 'mud_crab', count: 6 }, seaCtx(T0, 1000, 2)))).toBe('level');
      expect(code(runSeaAction(state, { kind: 'stock', index: TILE, speciesId: 'whale', count: 6 }, seaCtx()))).toBe('unknownSpecies');
      expect(ok(runSeaAction(state, { kind: 'stock', index: TILE, speciesId: 'whiteleg_shrimp', count: 75 }, seaCtx())).state.tiles[TILE].batch?.count).toBe(75);
    });

    it('feeds a hungry tile with the feed of its species from the inventory; the leftovers dirty the water', () => {
      const state = withBatch(newSea(), TILE, 'whiteleg_shrimp', { hunger: 40 });
      const result = ok(runSeaAction(state, { kind: 'feed', index: TILE }, seaCtx(T0 + MINUTE)));
      expect(result.state.inventory['feed:shrimp_pellet']).toBe(20 - 3);
      expect(result.state.tiles[TILE].batch).toEqual(jasmine.objectContaining({ hunger: 0, fedAt: T0 + MINUTE }));
      expect(result.state.tiles[TILE].cleanliness).toBe(98);
      expect(result.cost).toBe(0);
    });

    it('refuses to feed a tile that is not hungry yet, without enough feed, a filter feeder or an empty tile', () => {
      expect(code(runSeaAction(withBatch(newSea(), TILE, 'whiteleg_shrimp', { hunger: 10 }), { kind: 'feed', index: TILE }, seaCtx()))).toBe('notHungry');
      const noFeed = { ...withBatch(newSea(), TILE, 'whiteleg_shrimp', { hunger: 60 }), inventory: { 'feed:shrimp_pellet': 1 } };
      expect(runSeaAction(noFeed, { kind: 'feed', index: TILE }, seaCtx())).toEqual({ ok: false, error: { code: 'noFeed', need: 2 } });
      expect(code(runSeaAction(withBatch(newSea(), TILE, 'hard_clam', { hunger: 60 }), { kind: 'feed', index: TILE }, seaCtx()))).toBe('noFeeding');
      expect(code(runSeaAction(newSea(), { kind: 'feed', index: TILE }, seaCtx()))).toBe('empty');
      expect(code(runSeaAction(withBatch(newSea(), TILE, 'whiteleg_shrimp', { growth: 1, hunger: 60 }), { kind: 'feed', index: TILE }, seaCtx()))).toBe('notNeeded');
    });

    it('cleans a tile for coins', () => {
      const state = newSea();
      state.tiles[TILE].cleanliness = 40;
      const result = ok(runSeaAction(state, { kind: 'clean', index: TILE }, seaCtx()));
      expect(result.cost).toBe(8);
      expect(result.state.tiles[TILE].cleanliness).toBe(100);
      expect(code(runSeaAction(result.state, { kind: 'clean', index: TILE }, seaCtx()))).toBe('notNeeded');
      expect(code(runSeaAction(state, { kind: 'clean', index: LOCKED_TILE }, seaCtx()))).toBe('notBuilt');
    });

    it('treats a sick tile with one dose of medicine, which gives health back', () => {
      const sick = withItems(withBatch(newSea(), TILE, 'mud_crab', { sick: true, health: 50 }), { 'med:probiotic': 2 });
      const result = ok(runSeaAction(sick, { kind: 'treat', index: TILE }, seaCtx()));
      expect(result.state.tiles[TILE].batch).toEqual(jasmine.objectContaining({ sick: false, health: 70 }));
      expect(result.state.inventory['med:probiotic']).toBe(1);
      expect(code(runSeaAction(result.state, { kind: 'treat', index: TILE }, seaCtx()))).toBe('notSick');
      expect(runSeaAction(withBatch(newSea(), TILE, 'mud_crab', { sick: true }), { kind: 'treat', index: TILE }, seaCtx())).toEqual({ ok: false, error: { code: 'noMedicine', need: 1 } });
    });

    it('installs equipment from the inventory once per tile', () => {
      const state = withItems(newSea(), { 'gear:shelter': 1 });
      const result = ok(runSeaAction(state, { kind: 'installGear', index: TILE, gearId: 'gear:shelter' }, seaCtx()));
      expect(result.state.tiles[TILE].equipment).toEqual(['gear:shelter']);
      expect(result.state.inventory['gear:shelter']).toBeUndefined();
      expect(code(runSeaAction(withItems(result.state, { 'gear:shelter': 1 }), { kind: 'installGear', index: TILE, gearId: 'gear:shelter' }, seaCtx()))).toBe('installed');
      expect(code(runSeaAction(newSea(), { kind: 'installGear', index: TILE, gearId: 'gear:aerator' }, seaCtx()))).toBe('noGear');
      expect(code(runSeaAction(state, { kind: 'installGear', index: TILE, gearId: 'feed:trash_fish' }, seaCtx()))).toBe('unknownSupply');
    });
  });

  describe('harvest, holding tank and sale', () => {
    it('harvests a ready tile as one graded batch into the holding tank, with XP', () => {
      let state = withBatch(newSea(), TILE, 'whiteleg_shrimp', { growth: 1 });
      state.tiles[TILE].equipment = ['gear:shelter'];
      state.tiles[TILE].cleanliness = 70;
      const result = ok(runSeaAction(state, { kind: 'harvest', index: TILE }, seaCtx(T0 + MINUTE)));
      expect(result.xp).toBe(20);
      expect(result.state.tank.lots).toEqual([{ id: 1, speciesId: 'whiteleg_shrimp', count: 20, grade: 'L', harvestedAt: T0 + MINUTE, freshness: 100 }]);
      expect(result.state.tank.nextLotId).toBe(2);
      expect(result.state.tiles[TILE]).toEqual(jasmine.objectContaining({ batch: null, cleanliness: 70, equipment: ['gear:shelter'] }));
      state = result.state;
      expect(tankUsed(state)).toBe(20);
    });

    it('refuses a harvest before the batch is ready, or without room in the tank', () => {
      expect(code(runSeaAction(withBatch(newSea(), TILE, 'whiteleg_shrimp', { growth: 0.9 }), { kind: 'harvest', index: TILE }, seaCtx()))).toBe('notReady');
      const full = withLots(withBatch(newSea(), TILE, 'whiteleg_shrimp', { growth: 1 }), 30);
      expect(runSeaAction(full, { kind: 'harvest', index: TILE }, seaCtx())).toEqual({ ok: false, error: { code: 'tankFull', need: 10 } });
      expect(code(runSeaAction(newSea(), { kind: 'harvest', index: TILE }, seaCtx()))).toBe('empty');
    });

    it('sells a lot for its grade and freshness: stale produce sells for less', () => {
      const fresh = withLots(newSea(), 10, 100);
      expect(lotUnitPrice(SEA_FARM_CONFIG, FACTORY, fresh.tank.lots[0])).toBe(6);
      expect(lotUnitPrice(SEA_FARM_CONFIG, FACTORY, { ...fresh.tank.lots[0], grade: 'L' })).toBe(8);
      expect(lotUnitPrice(SEA_FARM_CONFIG, FACTORY, { ...fresh.tank.lots[0], freshness: 0 })).toBe(2);
      const sold = ok(runSeaAction(fresh, { kind: 'sellLot', lotId: 1 }, seaCtx()));
      expect(sold.earned).toBe(60);
      expect(sold.state.tank.lots).toEqual([]);
      expect(code(runSeaAction(sold.state, { kind: 'sellLot', lotId: 1 }, seaCtx()))).toBe('nothing');
    });

    it('sells everything in the tank at once', () => {
      const state = withLots(newSea(), 10);
      state.tank.lots.push({ id: 2, speciesId: 'mud_crab', count: 6, grade: 'premium', harvestedAt: T0, freshness: 100 });
      expect(ok(runSeaAction(state, { kind: 'sellAllLots' }, seaCtx())).earned).toBe(60 + 6 * Math.round(45 * 1.5));
      expect(code(runSeaAction(newSea(), { kind: 'sellAllLots' }, seaCtx()))).toBe('nothing');
    });

    it('upgrades the tank for more room, up to its last level', () => {
      const result = ok(runSeaAction(newSea(), { kind: 'upgradeTank' }, seaCtx()));
      expect(result.cost).toBe(400);
      expect(tankCapacity(SEA_FARM_CONFIG, result.state)).toBe(90);
      const top = { ...newSea(), tank: { level: 3, lots: [], nextLotId: 1 } };
      expect(code(runSeaAction(top, { kind: 'upgradeTank' }, seaCtx()))).toBe('maxLevel');
      expect(code(runSeaAction(newSea(), { kind: 'upgradeTank' }, seaCtx(T0, 100)))).toBe('coins');
    });
  });

  describe('what a tile shows and allows', () => {
    it('tells the status of each tile', () => {
      const ctx = seaCtx();
      let state = withBatch(newSea(), TILE, 'whiteleg_shrimp');
      expect(seaTileStatus(state, LOCKED_TILE, ctx)).toBe('locked');
      expect(seaTileStatus(state, tileIndex(SEA_FARM_CONFIG, 2, 1), ctx)).toBe('empty');
      expect(seaTileStatus(state, TILE, ctx)).toBe('growing');
      state = withBatch(state, TILE, 'whiteleg_shrimp', { softUntil: T0 + MINUTE });
      expect(seaTileStatus(state, TILE, ctx)).toBe('molting');
      expect(seaTileStatus(withBatch(state, TILE, 'whiteleg_shrimp', { hunger: 60 }), TILE, ctx)).toBe('hungry');
      expect(seaTileStatus(withBatch(state, TILE, 'whiteleg_shrimp', { sick: true }), TILE, ctx)).toBe('sick');
      expect(seaTileStatus(withBatch(state, TILE, 'whiteleg_shrimp', { growth: 1 }), TILE, ctx)).toBe('ready');
    });

    it('offers an action the tile allows even when the wallet or the inventory is short, and not otherwise', () => {
      const hungry = { ...withBatch(newSea(), TILE, 'whiteleg_shrimp', { hunger: 60 }), inventory: {} };
      expect(tileAllows(hungry, TILE, 'feed', seaCtx(T0, 0))).toBeTrue();
      expect(tileAllows(hungry, TILE, 'harvest', seaCtx())).toBeFalse();
      expect(tileAllows(hungry, TILE, 'treat', seaCtx())).toBeFalse();
      expect(tileAllows(hungry, TILE, 'stock', seaCtx())).toBeFalse();
      expect(tileAllows(hungry, TILE, 'shelter', seaCtx())).toBeTrue();
      expect(tileAllows(newSea(), TILE, 'stock', seaCtx())).toBeTrue();
      expect(tileAllows(newSea(), TILE, 'feed', seaCtx())).toBeFalse();
      expect(tileAllows(newSea(), TILE, 'clean', seaCtx())).toBeFalse();
      expect(tileAllows(withLots(withBatch(newSea(), TILE, 'whiteleg_shrimp', { growth: 1 }), 40), TILE, 'harvest', seaCtx())).toBeTrue();
      expect(tileAllows(newSea(), LOCKED_TILE, 'stock', seaCtx())).toBeFalse();
    });
  });

  describe('selling goods back (Aqua Store)', () => {
    it('prices a unit of an item from what it was bought for: a juvenile, a pellet of a pack', () => {
      expect(itemUnitPrice(seaCtx(), SHRIMP)).toBe(1);
      expect(itemUnitPrice(seaCtx(), 'feed:shrimp_pellet')).toBe(0.5);
      expect(itemUnitPrice(seaCtx(), 'nope')).toBeUndefined();
      expect(itemSellValue(seaCtx(), 'feed:shrimp_pellet', 7, 0.5)).toBe(1);
    });

    it('sells juveniles and supplies back at the rate given, in whole coins', () => {
      const state = withItems(newSea(), { [SHRIMP]: 30, 'gear:aerator': 1 });
      const juveniles = ok(runSeaAction(state, { kind: 'sellItem', key: SHRIMP, quantity: 10, rate: 0.5 }, seaCtx()));
      expect(juveniles.earned).toBe(5);
      expect(juveniles.state.inventory[SHRIMP]).toBe(20);
      const gear = ok(runSeaAction(state, { kind: 'sellItem', key: 'gear:aerator', quantity: 1, rate: 0.5 }, seaCtx()));
      expect(gear.earned).toBe(60);
      expect(gear.state.inventory['gear:aerator']).toBeUndefined();
    });

    it('refuses to sell more than is owned, an unknown item, or so little it would earn nothing, and changes nothing', () => {
      const state = withItems(newSea(), { [SHRIMP]: 3 });
      expect(code(runSeaAction(state, { kind: 'sellItem', key: SHRIMP, quantity: 4, rate: 0.5 }, seaCtx()))).toBe('quantity');
      expect(code(runSeaAction(state, { kind: 'sellItem', key: SHRIMP, quantity: 0, rate: 0.5 }, seaCtx()))).toBe('quantity');
      expect(code(runSeaAction(state, { kind: 'sellItem', key: SHRIMP, quantity: 1, rate: 0.5 }, seaCtx()))).toBe('quantity');
      expect(code(runSeaAction(state, { kind: 'sellItem', key: 'juvenile:nope', quantity: 1, rate: 0.5 }, seaCtx()))).toBe('unknownSpecies');
      expect(code(runSeaAction(state, { kind: 'sellItem', key: 'feed:nope', quantity: 1, rate: 0.5 }, seaCtx()))).toBe('unknownSupply');
    });
  });
});
