import { AQUA_CONFIG } from '../config/aquaculture.config';
import { AquaResult, AquaState, AquaSuccess } from '../model/aquaculture.types';
import { ctx, MINUTE, newState, T0, withStock } from '../testing/aqua-test-kit';
import {
  isRegionOpen,
  plotStatus,
  regionAccess,
  regionSpecies,
  runAquaAction,
  speciesRegions,
} from './aquaculture-actions';

function ok(result: AquaResult): AquaSuccess {
  if (!result.ok) throw new Error(`expected success, got ${result.error.code}`);
  return result;
}

function code(result: AquaResult): string | null {
  return result.ok ? null : result.error.code;
}

function unlocked(state: AquaState = newState()): AquaState {
  return { ...state, unlocked: ['offshore'] };
}

describe('aquaculture actions', () => {
  describe('regions', () => {
    it('opens Farming land, Pond and Sea bay from the start and keeps Offshore locked', () => {
      const state = newState();
      expect(['farm', 'pond', 'sea-bay'].every((id) => isRegionOpen(AQUA_CONFIG, state, id))).toBeTrue();
      expect(isRegionOpen(AQUA_CONFIG, state, 'offshore')).toBeFalse();
      expect(isRegionOpen(AQUA_CONFIG, state, 'moon')).toBeFalse();
    });

    it('tells what a locked region takes and whether the player has it', () => {
      expect(regionAccess(AQUA_CONFIG, newState(), 'offshore', 9, 6000)).toEqual({
        open: false,
        unlock: { level: 10, cost: 5000, levelOk: false, coinsOk: true },
      });
      expect(regionAccess(AQUA_CONFIG, newState(), 'pond', 1, 0)).toEqual({ open: true, unlock: null });
      expect(regionAccess(AQUA_CONFIG, newState(), 'moon', 1, 0)).toEqual({ open: false, unlock: null });
    });

    it('refuses to unlock Offshore below level 10, and takes nothing', () => {
      const state = newState();
      expect(runAquaAction(state, { kind: 'unlockRegion', regionId: 'offshore' }, ctx(T0, 100_000, 9))).toEqual({ ok: false, error: { code: 'level', need: 10 } });
      expect(state.unlocked).toEqual([]);
    });

    it('refuses to unlock Offshore with less than 5,000 coins', () => {
      expect(runAquaAction(newState(), { kind: 'unlockRegion', regionId: 'offshore' }, ctx(T0, 4999, 10))).toEqual({ ok: false, error: { code: 'coins', need: 1 } });
    });

    it('unlocks Offshore at level 10 for 5,000 coins, once', () => {
      const result = ok(runAquaAction(newState(), { kind: 'unlockRegion', regionId: 'offshore' }, ctx(T0, 5000, 10)));
      expect(result.cost).toBe(5000);
      expect(result.state.unlocked).toEqual(['offshore']);
      expect(code(runAquaAction(result.state, { kind: 'unlockRegion', regionId: 'offshore' }, ctx()))).toBe('alreadyUnlocked');
      expect(code(runAquaAction(newState(), { kind: 'unlockRegion', regionId: 'pond' }, ctx()))).toBe('alreadyUnlocked');
      expect(code(runAquaAction(newState(), { kind: 'unlockRegion', regionId: 'moon' }, ctx()))).toBe('unknownRegion');
    });

    it('lists the species a region keeps', () => {
      expect(regionSpecies(AQUA_CONFIG, 'offshore').map((species) => species.id)).toEqual(['cobia', 'pearl_oyster']);
      // The bay's farm is a tile grid of its own (RXF-016), not plots.
      expect(regionSpecies(AQUA_CONFIG, 'sea-bay')).toEqual([]);
      expect(regionSpecies(AQUA_CONFIG, 'moon')).toEqual([]);
    });
  });

  describe('plot status', () => {
    it('reads locked, empty, growing, hungry, sick and ready', () => {
      let state = newState();
      expect(plotStatus(AQUA_CONFIG, state, 'pond-3', T0)).toBe('locked');
      expect(plotStatus(AQUA_CONFIG, state, 'pond-1', T0)).toBe('empty');
      state = withStock(state, 'pond-1', 'tilapia', { fedUntil: T0 + MINUTE });
      expect(plotStatus(AQUA_CONFIG, state, 'pond-1', T0)).toBe('growing');
      expect(plotStatus(AQUA_CONFIG, state, 'pond-1', T0 + 2 * MINUTE)).toBe('hungry');
      expect(plotStatus(AQUA_CONFIG, withStock(state, 'pond-1', 'tilapia', { sick: true }), 'pond-1', T0)).toBe('sick');
      expect(plotStatus(AQUA_CONFIG, withStock(state, 'pond-1', 'tilapia', { growth: 1, sick: true }), 'pond-1', T0)).toBe('ready');
      expect(plotStatus(AQUA_CONFIG, state, 'nowhere', T0)).toBe('locked');
    });
  });

  describe('building and stocking', () => {
    it('builds a plot for sale and refuses a second time or without the coins', () => {
      const result = ok(runAquaAction(newState(), { kind: 'build', plotId: 'pond-3' }, ctx()));
      expect(result.cost).toBe(300);
      expect(result.state.plots['pond-3'].built).toBeTrue();
      expect(code(runAquaAction(result.state, { kind: 'build', plotId: 'pond-3' }, ctx()))).toBe('alreadyBuilt');
      expect(runAquaAction(newState(), { kind: 'build', plotId: 'pond-3' }, ctx(T0, 299))).toEqual({ ok: false, error: { code: 'coins', need: 1 } });
    });

    it('stocks an empty plot, which comes fed', () => {
      const result = ok(runAquaAction(newState(), { kind: 'stock', plotId: 'pond-1', speciesId: 'tilapia' }, ctx()));
      expect(result.cost).toBe(40);
      expect(result.state.plots['pond-1']).toEqual(jasmine.objectContaining({ speciesId: 'tilapia', growth: 0, fedUntil: T0 + 8 * MINUTE }));
      expect(code(runAquaAction(result.state, { kind: 'stock', plotId: 'pond-1', speciesId: 'shrimp' }, ctx()))).toBe('occupied');
    });

    it('refuses to stock what the plot does not keep, an unknown species, a plot not built or without the coins', () => {
      const state = newState();
      expect(code(runAquaAction(state, { kind: 'stock', plotId: 'pond-1', speciesId: 'cobia' }, ctx()))).toBe('speciesNotAllowed');
      expect(code(runAquaAction(state, { kind: 'stock', plotId: 'pond-1', speciesId: 'whale' }, ctx()))).toBe('unknownSpecies');
      expect(code(runAquaAction(state, { kind: 'stock', plotId: 'pond-3', speciesId: 'tilapia' }, ctx()))).toBe('notBuilt');
      expect(code(runAquaAction(state, { kind: 'stock', plotId: 'nowhere', speciesId: 'tilapia' }, ctx()))).toBe('unknownPlot');
      expect(runAquaAction(state, { kind: 'stock', plotId: 'pond-1', speciesId: 'tilapia' }, ctx(T0, 10))).toEqual({ ok: false, error: { code: 'coins', need: 30 } });
    });

    it('cannot enter a locked region: its plots refuse every action', () => {
      const state = newState();
      expect(code(runAquaAction(state, { kind: 'stock', plotId: 'off-cage-1', speciesId: 'cobia' }, ctx()))).toBe('locked');
      expect(code(runAquaAction(state, { kind: 'build', plotId: 'off-cage-2' }, ctx()))).toBe('locked');
      expect(code(runAquaAction(state, { kind: 'feedRegion', regionId: 'offshore' }, ctx()))).toBe('locked');
      expect(code(runAquaAction(state, { kind: 'maintain', regionId: 'offshore', plotId: 'off-cage-1' }, ctx()))).toBe('locked');
      expect(ok(runAquaAction(unlocked(), { kind: 'stock', plotId: 'off-cage-1', speciesId: 'cobia' }, ctx())).cost).toBe(300);
    });
  });

  describe('feeding', () => {
    it('refuses to feed until half of the last feeding is used', () => {
      const stocked = ok(runAquaAction(newState(), { kind: 'stock', plotId: 'pond-1', speciesId: 'tilapia' }, ctx())).state;
      expect(code(runAquaAction(stocked, { kind: 'feed', plotId: 'pond-1' }, ctx(T0 + 3 * MINUTE)))).toBe('notHungry');
      const fed = ok(runAquaAction(stocked, { kind: 'feed', plotId: 'pond-1' }, ctx(T0 + 4 * MINUTE)));
      expect(fed.cost).toBe(5);
      expect(fed.state.plots['pond-1'].fedUntil).toBe(T0 + 12 * MINUTE);
      expect(fed.state.water['pond'].cleanliness).toBe(97);
    });

    it('dirties a sea cage when it is fed', () => {
      const state = withStock(unlocked(), 'off-cage-1', 'cobia', { fedUntil: T0 });
      expect(ok(runAquaAction(state, { kind: 'feed', plotId: 'off-cage-1' }, ctx())).state.plots['off-cage-1'].cleanliness).toBe(97);
    });

    it('refuses to feed filter feeders, empty plots, ready plots and without the coins', () => {
      expect(code(runAquaAction(withStock(unlocked(), 'off-rack-1', 'pearl_oyster'), { kind: 'feed', plotId: 'off-rack-1' }, ctx()))).toBe('noFeed');
      expect(code(runAquaAction(newState(), { kind: 'feed', plotId: 'pond-1' }, ctx()))).toBe('empty');
      expect(code(runAquaAction(withStock(newState(), 'pond-1', 'tilapia', { growth: 1 }), { kind: 'feed', plotId: 'pond-1' }, ctx()))).toBe('notReady');
      expect(code(runAquaAction(withStock(newState(), 'pond-1', 'tilapia', { fedUntil: T0 }), { kind: 'feed', plotId: 'pond-1' }, ctx(T0, 4)))).toBe('coins');
    });

    it('feeds every hungry plot of a region, or none when the coins run out half way', () => {
      let state = withStock(newState(), 'pond-1', 'tilapia', { fedUntil: T0 });
      state = withStock(state, 'pond-2', 'tilapia', { fedUntil: T0 });
      expect(code(runAquaAction(state, { kind: 'feedRegion', regionId: 'pond' }, ctx(T0, 9)))).toBe('coins');
      const fed = ok(runAquaAction(state, { kind: 'feedRegion', regionId: 'pond' }, ctx(T0, 10)));
      expect(fed.cost).toBe(10);
      expect(fed.state.plots['pond-2'].fedUntil).toBe(T0 + 8 * MINUTE);
      expect(code(runAquaAction(fed.state, { kind: 'feedRegion', regionId: 'pond' }, ctx()))).toBe('nothing');
    });
  });

  describe('maintenance', () => {
    it('aerates the pond: oxygen full, cleaner water, sick plots cured', () => {
      let state = withStock(newState(), 'pond-1', 'tilapia', { sick: true });
      state = { ...state, water: { ...state.water, pond: { oxygen: 20, cleanliness: 50 } } };
      const result = ok(runAquaAction(state, { kind: 'maintain', regionId: 'pond', plotId: null }, ctx()));
      expect(result.cost).toBe(15);
      expect(result.state.water['pond']).toEqual({ oxygen: 100, cleanliness: 80 });
      expect(result.state.plots['pond-1'].sick).toBeFalse();
      expect(code(runAquaAction(newState(), { kind: 'maintain', regionId: 'pond', plotId: null }, ctx()))).toBe('notNeeded');
      expect(ok(runAquaAction(state, { kind: 'maintainRegion', regionId: 'pond' }, ctx())).cost).toBe(15);
    });

    it('cleans one sea plot and cures it', () => {
      const state = withStock(unlocked(), 'off-cage-1', 'cobia', { cleanliness: 40, sick: true });
      const result = ok(runAquaAction(state, { kind: 'maintain', regionId: 'offshore', plotId: 'off-cage-1' }, ctx()));
      expect(result.cost).toBe(25);
      expect(result.state.plots['off-cage-1']).toEqual(jasmine.objectContaining({ cleanliness: 100, sick: false }));
      expect(code(runAquaAction(result.state, { kind: 'maintain', regionId: 'offshore', plotId: 'off-cage-1' }, ctx()))).toBe('notNeeded');
      expect(code(runAquaAction(state, { kind: 'maintain', regionId: 'offshore', plotId: 'pond-1' }, ctx()))).toBe('unknownPlot');
      expect(code(runAquaAction(state, { kind: 'maintain', regionId: 'offshore', plotId: null }, ctx()))).toBe('notNeeded');
      expect(code(runAquaAction(state, { kind: 'maintain', regionId: 'farm', plotId: null }, ctx()))).toBe('notNeeded');
      expect(code(runAquaAction(state, { kind: 'maintain', regionId: 'moon', plotId: null }, ctx()))).toBe('unknownRegion');
    });

    it('cleans every stocked sea plot that is dirty or sick', () => {
      let state = withStock(unlocked(), 'off-cage-1', 'cobia', { cleanliness: 50 });
      state = withStock(state, 'off-rack-1', 'pearl_oyster', { cleanliness: 95 });
      const result = ok(runAquaAction(state, { kind: 'maintainRegion', regionId: 'offshore' }, ctx()));
      expect(result.cost).toBe(25);
      expect(result.state.plots['off-rack-1'].cleanliness).toBe(95);
      expect(code(runAquaAction(result.state, { kind: 'maintainRegion', regionId: 'offshore' }, ctx()))).toBe('nothing');
    });
  });

  describe('harvest and sale', () => {
    it('harvests a ready plot into the catch and gives XP', () => {
      const result = ok(runAquaAction(withStock(newState(), 'pond-1', 'tilapia', { growth: 1 }), { kind: 'harvest', plotId: 'pond-1' }, ctx()));
      expect(result.gained).toEqual({ tilapia: 6 });
      expect(result.xp).toBe(15);
      expect(result.state.catch).toEqual({ tilapia: 6 });
      expect(result.state.plots['pond-1'].speciesId).toBeNull();
      expect(code(runAquaAction(withStock(newState(), 'pond-1', 'tilapia', { growth: 0.9 }), { kind: 'harvest', plotId: 'pond-1' }, ctx()))).toBe('notReady');
      expect(code(runAquaAction(newState(), { kind: 'harvest', plotId: 'pond-1' }, ctx()))).toBe('empty');
    });

    it('allows an early harvest only during a storm warning and from half grown', () => {
      const state = withStock(unlocked(), 'off-cage-1', 'cobia', { growth: 0.6 });
      const warning = state.storms['offshore'].nextAt - 5 * MINUTE;
      expect(code(runAquaAction(state, { kind: 'harvest', plotId: 'off-cage-1' }, ctx(T0)))).toBe('notReady');
      const early = ok(runAquaAction(state, { kind: 'harvest', plotId: 'off-cage-1' }, ctx(warning)));
      expect(early.gained).toEqual({ cobia: 3 });
      expect(early.xp).toBe(42);
      expect(code(runAquaAction(withStock(state, 'off-cage-1', 'cobia', { growth: 0.4 }), { kind: 'harvest', plotId: 'off-cage-1' }, ctx(warning)))).toBe('notReady');
      // The pond has no storms, so no early harvest there.
      expect(code(runAquaAction(withStock(state, 'pond-1', 'tilapia', { growth: 0.9 }), { kind: 'harvest', plotId: 'pond-1' }, ctx(warning)))).toBe('notReady');
    });

    it('harvests every ready plot of a region at once', () => {
      let state = withStock(newState(), 'pond-1', 'tilapia', { growth: 1 });
      state = withStock(state, 'pond-2', 'shrimp', { growth: 1 });
      const result = ok(runAquaAction(state, { kind: 'harvestRegion', regionId: 'pond' }, ctx()));
      expect(result.gained).toEqual({ tilapia: 6, shrimp: 10 });
      expect(result.xp).toBe(33);
      expect(code(runAquaAction(result.state, { kind: 'harvestRegion', regionId: 'pond' }, ctx()))).toBe('nothing');
    });

    it('sells part of the catch at the species price, never more than there is', () => {
      const state = { ...newState(), catch: { tilapia: 6 } };
      const sold = ok(runAquaAction(state, { kind: 'sellCatch', speciesId: 'tilapia', quantity: 4 }, ctx()));
      expect(sold.earned).toBe(72);
      expect(sold.state.catch).toEqual({ tilapia: 2 });
      expect(code(runAquaAction(sold.state, { kind: 'sellCatch', speciesId: 'tilapia', quantity: 3 }, ctx()))).toBe('nothing');
      expect(code(runAquaAction(sold.state, { kind: 'sellCatch', speciesId: 'tilapia', quantity: 0 }, ctx()))).toBe('nothing');
      expect(code(runAquaAction(sold.state, { kind: 'sellCatch', speciesId: 'whale', quantity: 1 }, ctx()))).toBe('unknownSpecies');
      expect(ok(runAquaAction(sold.state, { kind: 'sellCatch', speciesId: 'tilapia', quantity: 2 }, ctx())).state.catch).toEqual({});
    });

    it('sells all the catch of a region and leaves the other regions alone', () => {
      const state = { ...newState(), catch: { tilapia: 6, shrimp: 10, cobia: 5 } };
      const sold = ok(runAquaAction(state, { kind: 'sellRegionCatch', regionId: 'pond' }, ctx()));
      expect(sold.earned).toBe(6 * 18 + 10 * 12);
      expect(sold.state.catch).toEqual({ cobia: 5 });
      expect(code(runAquaAction(sold.state, { kind: 'sellRegionCatch', regionId: 'pond' }, ctx()))).toBe('nothing');
    });
  });

  describe('storm protection', () => {
    it('reinforces a stocked plot of a stormy region once', () => {
      const state = withStock(unlocked(), 'off-cage-1', 'cobia');
      const result = ok(runAquaAction(state, { kind: 'reinforce', plotId: 'off-cage-1' }, ctx()));
      expect(result.cost).toBe(150);
      expect(result.state.plots['off-cage-1'].reinforced).toBeTrue();
      expect(code(runAquaAction(result.state, { kind: 'reinforce', plotId: 'off-cage-1' }, ctx()))).toBe('reinforced');
      expect(code(runAquaAction(unlocked(), { kind: 'reinforce', plotId: 'off-cage-1' }, ctx()))).toBe('empty');
      expect(code(runAquaAction(withStock(newState(), 'pond-1', 'tilapia'), { kind: 'reinforce', plotId: 'pond-1' }, ctx()))).toBe('noStorm');
    });

    it('refuses to stock, feed or reinforce while a storm rages', () => {
      const base = withStock(unlocked(), 'off-cage-1', 'cobia', { fedUntil: T0 });
      const nextAt = base.storms['offshore'].nextAt;
      const raging = { ...base, storms: { offshore: { nextAt, endsAt: nextAt + 3 * MINUTE, count: 0 } } };
      expect(code(runAquaAction(raging, { kind: 'stock', plotId: 'off-rack-1', speciesId: 'pearl_oyster' }, ctx(nextAt)))).toBe('storm');
      expect(code(runAquaAction(raging, { kind: 'feed', plotId: 'off-cage-1' }, ctx(nextAt)))).toBe('storm');
      expect(code(runAquaAction(raging, { kind: 'feedRegion', regionId: 'offshore' }, ctx(nextAt)))).toBe('storm');
      expect(code(runAquaAction(raging, { kind: 'reinforce', plotId: 'off-cage-1' }, ctx(nextAt)))).toBe('storm');
    });
  });
});

describe('aquaculture seed stock (Aqua Store)', () => {
  it('buys seed stock for the seed cost of each, to stock plots later', () => {
    const result = ok(runAquaAction(newState(), { kind: 'buySeedStock', speciesId: 'tilapia', quantity: 3 }, ctx()));
    expect(result.cost).toBe(120);
    expect(result.state.juveniles['tilapia']).toBe(3);
  });

  it('refuses seed stock of a species only kept in locked regions, a bad quantity or without the coins, and takes nothing', () => {
    const state = newState();
    expect(code(runAquaAction(state, { kind: 'buySeedStock', speciesId: 'cobia', quantity: 1 }, ctx()))).toBe('locked');
    expect(code(runAquaAction(state, { kind: 'buySeedStock', speciesId: 'tilapia', quantity: 0 }, ctx()))).toBe('quantity');
    expect(code(runAquaAction(state, { kind: 'buySeedStock', speciesId: 'tilapia', quantity: 1.5 }, ctx()))).toBe('quantity');
    expect(code(runAquaAction(state, { kind: 'buySeedStock', speciesId: 'nope', quantity: 1 }, ctx()))).toBe('unknownSpecies');
    const poor = runAquaAction(state, { kind: 'buySeedStock', speciesId: 'tilapia', quantity: 2 }, ctx(T0, 79));
    expect(poor.ok ? null : poor.error).toEqual({ code: 'coins', need: 1 });
    expect(ok(runAquaAction(unlocked(state), { kind: 'buySeedStock', speciesId: 'cobia', quantity: 1 }, ctx())).state.juveniles['cobia']).toBe(1);
  });

  it('stocks a plot with seed stock owned before paying for one', () => {
    const owned = ok(runAquaAction(newState(), { kind: 'buySeedStock', speciesId: 'tilapia', quantity: 1 }, ctx())).state;
    const first = ok(runAquaAction(owned, { kind: 'stock', plotId: 'pond-1', speciesId: 'tilapia' }, ctx()));
    expect(first.cost).toBe(0);
    expect(first.state.juveniles['tilapia']).toBeUndefined();
    const second = ok(runAquaAction(first.state, { kind: 'stock', plotId: 'pond-2', speciesId: 'tilapia' }, ctx()));
    expect(second.cost).toBe(AQUA_CONFIG.species.find((species) => species.id === 'tilapia')!.seedCost);
  });

  it('stocks with seed stock owned even without coins', () => {
    const owned = ok(runAquaAction(newState(), { kind: 'buySeedStock', speciesId: 'tilapia', quantity: 1 }, ctx())).state;
    expect(ok(runAquaAction(owned, { kind: 'stock', plotId: 'pond-1', speciesId: 'tilapia' }, ctx(T0, 0))).state.plots['pond-1'].speciesId).toBe('tilapia');
  });

  it('sells seed stock back at the rate given, rounded down, and no more than is owned', () => {
    const owned = ok(runAquaAction(newState(), { kind: 'buySeedStock', speciesId: 'shrimp', quantity: 3 }, ctx())).state;
    const sold = ok(runAquaAction(owned, { kind: 'sellSeedStock', speciesId: 'shrimp', quantity: 2, rate: 0.5 }, ctx()));
    expect(sold.earned).toBe(60);
    expect(sold.state.juveniles['shrimp']).toBe(1);
    expect(code(runAquaAction(owned, { kind: 'sellSeedStock', speciesId: 'shrimp', quantity: 4, rate: 0.5 }, ctx()))).toBe('quantity');
    expect(code(runAquaAction(owned, { kind: 'sellSeedStock', speciesId: 'tilapia', quantity: 1, rate: 0.5 }, ctx()))).toBe('quantity');
  });

  it('names the regions that keep a species', () => {
    expect(speciesRegions(AQUA_CONFIG, 'tilapia').map((region) => region.id)).toEqual(['pond']);
    expect(speciesRegions(AQUA_CONFIG, 'cobia').map((region) => region.id)).toEqual(['offshore']);
  });
});
