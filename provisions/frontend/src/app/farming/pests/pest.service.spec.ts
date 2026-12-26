import { PestConfig } from '../config/pest.config';
import { SeasonConfig } from '../config/season.config';
import { Season } from '../model/types';
import { load, serialize } from '../persistence/planting-save';
import { SeededRng } from '../ports/in-memory';
import { createFixture, FixtureOptions, plantAt } from '../testing/farming-test-kit';
import { PestService } from './pest.service';

describe('PestService (RXF-011)', () => {
  function setup(options: FixtureOptions = {}, config = PestConfig) {
    const f = createFixture({ width: 10, height: 10, energy: 10_000, daysPerSeason: 1000, ...options });
    const pests = new PestService({ ...f, rng: new SeededRng(options.seed ?? 3), config });
    const crop = (x: number, y = 0) => f.grid.get(x, y)!.crop!;
    const water = () => [...f.grid.plots()].forEach((plot) => (plot.watered = plot.crop !== null));
    const endDay = () => {
      water();
      f.growth.endDay();
    };
    const types = () => f.events.map((e) => e.type);
    return { ...f, f, pests, crop, endDay, types };
  }
  const always = { ...PestConfig, spawnChance: 1e9 };
  const count = (t: ReturnType<typeof setup>) => t.events.filter((e) => e.type === 'PestsAppeared').length;

  it('come far more often in summer than in spring, and never in winter', () => {
    const spawned = (season: Season) => {
      const t = setup({ season, seed: 11 });
      // Placed by hand: not every crop can be planted in winter.
      [...t.grid.plots()].forEach((plot) => {
        plot.state = 'planted';
        plot.crop = { cropId: 'banana_tree', stageIndex: 2, daysInStage: 0, consecutiveDryDays: 0, withered: false, plantedOnDay: 1, harvestsDone: 0 };
      });
      for (let day = 0; day < 40; day++) {
        t.growth.endDay();
        [...t.grid.plots()].forEach((plot) => delete plot.crop!.pestDays);
      }
      return count(t);
    };
    const [spring, summer, autumn, winter] = (['spring', 'summer', 'autumn', 'winter'] as const).map(spawned);
    expect(winter).toBe(0);
    expect(summer).toBeGreaterThan(spring * 4);
    expect(summer).toBeGreaterThan(autumn * 4);
    expect(spring).toBeGreaterThan(0);
  });

  it('leave every crop when winter begins', () => {
    const t = setup({ season: 'autumn', dayInSeason: 2, daysPerSeason: 2 });
    plantAt(t.f, 0, 0, 'cabbage');
    t.crop(0).cropId = 'banana_tree';
    t.crop(0).pestDays = 1;
    t.endDay();
    expect(t.crop(0).withered).toBeFalse();
    expect('pestDays' in t.crop(0)).toBeFalse();
    expect(t.types()).toContain('PestsRemoved');
  });

  it('halve the growth of the crop they sit on', () => {
    const t = setup({}, { ...PestConfig, spawnChance: 0 });
    plantAt(t.f, 0, 0, 'cabbage');
    plantAt(t.f, 1, 0, 'cabbage');
    t.crop(0).pestDays = 0;
    t.endDay();
    expect([t.crop(0).stageIndex, t.crop(0).daysInStage]).toEqual([0, 0.5]);
    expect(t.crop(1).stageIndex).toBe(1);
  });

  it('kill the crop on the day after the last one it withstands', () => {
    const t = setup({}, { ...always, daysToWither: 2 });
    plantAt(t.f, 0, 0, 'cabbage');
    t.endDay();
    expect(t.crop(0).pestDays).toBe(0);
    t.endDay();
    t.endDay();
    expect([t.crop(0).pestDays, t.crop(0).withered]).toEqual([2, false]);
    t.endDay();
    expect(t.crop(0).withered).toBeTrue();
    expect(t.crop(0).pestDays).toBeUndefined();
    expect(t.events).toContain({ type: 'CropWithered', x: 0, y: 0, cropId: 'cabbage', reason: 'pest' });
  });

  it('do not settle on dead crops', () => {
    const t = setup({}, always);
    plantAt(t.f, 0, 0, 'carrot');
    t.crop(0).withered = true;
    t.endDay();
    expect(count(t)).toBe(0);
  });

  it('are picked off by the player for a little energy; a refusal changes nothing', () => {
    const t = setup();
    plantAt(t.f, 0, 0, 'carrot');
    t.crop(0).pestDays = 1;
    const { energy } = t.stats;
    expect(t.pests.remove(0, 0).ok).toBeTrue();
    expect(t.stats.energy).toBe(energy - PestConfig.removeEnergyCost);
    expect(t.events[t.events.length - 1]).toEqual({ type: 'PestsRemoved', x: 0, y: 0, cropId: 'carrot' });
    expect(t.pests.remove(0, 0)).toEqual({ ok: false, reason: 'NO_PESTS' });
    expect(t.pests.remove(1, 0)).toEqual({ ok: false, reason: 'NO_CROP' });
    expect(t.pests.remove(-1, 0)).toEqual({ ok: false, reason: 'OUT_OF_BOUNDS' });
    t.crop(0).pestDays = 1;
    t.stats.energy = 0;
    expect(t.pests.remove(0, 0)).toEqual({ ok: false, reason: 'INSUFFICIENT_ENERGY' });
    expect(t.crop(0).pestDays).toBe(1);
  });

  describe('pesticide', () => {
    const sulphur = 'pesticide_sulphur';

    it('kills the pests of one crop for one unit, and no energy', () => {
      const t = setup();
      plantAt(t.f, 0, 0, 'carrot');
      t.crop(0).pestDays = 2;
      t.inventory.add(sulphur, 3);
      const { energy } = t.stats;
      expect(t.pests.spray(0, 0, sulphur)).toEqual({ ok: true, value: undefined });
      expect('pestDays' in t.crop(0)).toBeFalse();
      expect(t.inventory.count(sulphur)).toBe(2);
      expect(t.stats.energy).toBe(energy);
      expect(t.events[t.events.length - 1]).toEqual({ type: 'PestsRemoved', x: 0, y: 0, cropId: 'carrot' });
    });

    it('takes one unit per infested crop: two units for two crops', () => {
      const t = setup();
      plantAt(t.f, 0, 0, 'carrot');
      plantAt(t.f, 1, 0, 'carrot');
      t.crop(0).pestDays = 0;
      t.crop(1).pestDays = 3;
      t.inventory.add(sulphur, 2);
      expect(t.pests.spray(0, 0, sulphur).ok).toBeTrue();
      expect(t.pests.spray(1, 0, sulphur).ok).toBeTrue();
      expect(t.inventory.count(sulphur)).toBe(0);
      expect([t.crop(0).pestDays, t.crop(1).pestDays]).toEqual([undefined, undefined]);
    });

    it('uses nothing on a crop without pests, a dead crop, an empty plot or outside the field', () => {
      const t = setup();
      plantAt(t.f, 0, 0, 'carrot');
      plantAt(t.f, 2, 0, 'carrot');
      t.crop(2).withered = true;
      t.crop(2).pestDays = 1;
      t.inventory.add(sulphur, 1);
      expect(t.pests.spray(0, 0, sulphur)).toEqual({ ok: false, reason: 'NO_PESTS' });
      expect(t.pests.spray(2, 0, sulphur)).toEqual({ ok: false, reason: 'NO_CROP' });
      expect(t.pests.spray(1, 0, sulphur)).toEqual({ ok: false, reason: 'NO_CROP' });
      expect(t.pests.spray(-1, 0, sulphur)).toEqual({ ok: false, reason: 'OUT_OF_BOUNDS' });
      expect(t.inventory.count(sulphur)).toBe(1);
    });

    it('refuses with no pesticide left, and the pests stay', () => {
      const t = setup();
      plantAt(t.f, 0, 0, 'carrot');
      t.crop(0).pestDays = 1;
      expect(t.pests.spray(0, 0, sulphur)).toEqual({ ok: false, reason: 'NO_ITEM_IN_INVENTORY' });
      expect(t.crop(0).pestDays).toBe(1);
      expect(t.types()).not.toContain('PestsRemoved');
    });

    it('refuses when no inventory was given to the service', () => {
      const f = createFixture({ width: 2, height: 1, energy: 100 });
      const pests = new PestService({ grid: f.grid, stats: f.stats, rng: new SeededRng(1), bus: f.bus });
      plantAt(f, 0, 0, 'carrot');
      f.grid.get(0, 0)!.crop!.pestDays = 0;
      f.inventory.add(sulphur, 1);
      expect(pests.spray(0, 0, sulphur)).toEqual({ ok: false, reason: 'NO_ITEM_IN_INVENTORY' });
    });
  });

  it('follow the config: pests stay away when the season rate is set to 0', () => {
    const summer = { ...SeasonConfig.seasons.summer, pestRate: 0 };
    const f = createFixture({ season: 'summer' });
    new PestService({ ...f, config: always, seasons: { ...SeasonConfig, seasons: { ...SeasonConfig.seasons, summer } } });
    plantAt(f, 0, 0, 'tomato');
    f.growth.endDay();
    expect(f.grid.get(0, 0)!.crop!.pestDays).toBeUndefined();
  });

  it('are part of the save, and broken data only removes them', () => {
    const t = setup();
    plantAt(t.f, 0, 0, 'carrot');
    plantAt(t.f, 1, 0, 'carrot');
    t.crop(0).pestDays = 2;
    t.crop(1).pestDays = -3;
    const blob = JSON.parse(JSON.stringify(serialize(t.grid)));
    const logger = jasmine.createSpyObj('logger', ['warn', 'error']);
    expect(load(blob, t.grid, t.registry, logger).repairs.length).toBe(1);
    expect([t.crop(0).pestDays, t.crop(1).pestDays]).toEqual([2, undefined]);
  });
});
