import { PestConfig } from '../config/pest.config';
import { PlotGrid } from '../land/plot-grid';
import { ActionResult, hasSoil, isOrnamentalCrop } from '../model/types';
import { load, SaveLogger, serialize } from '../persistence/planting-save';
import { PestService } from '../pests/pest.service';
import { SeededRng } from '../ports/in-memory';
import { createFixture, FixtureOptions, plantAt } from '../testing/farming-test-kit';
import { StormCoverService } from '../weather/storm-cover.service';

const reasonOf = (r: ActionResult<unknown>) => (r.ok ? null : r.reason);
const SEED = 'dracaena_sapling';

/** Ornamental trees (dragon tree): planted grown on grass or soil, never wither, bear nothing, and can be moved. */
describe('ornamental crops', () => {
  // Column 4 is grass outside the land (not tillable) where an ornamental may still stand; row 4 may hold nothing.
  function setup(options: FixtureOptions = {}) {
    const f = createFixture({
      energy: 100,
      isTillable: (x) => x < 4,
      isPlaceable: (_x, y) => y < 4,
      ...options,
    });
    f.inventory.add(SEED, 5);
    return f;
  }

  describe('plant', () => {
    it('plants a dragon tree already grown on grass, with no tilling, and marks it as standing on grass', () => {
      const f = setup({ day: 3 });
      expect(f.planting.plant(4, 1, SEED).ok).toBeTrue();

      const plot = f.grid.get(4, 1)!;
      expect(plot.state).toBe('planted');
      expect(plot.crop!.cropId).toBe('dracaena_tree');
      expect(plot.crop!.stageIndex).toBe(f.registry.get('dracaena_tree')!.stages.length - 1);
      expect(plot.crop!.onGrass).toBeTrue();
      expect(plot.crop!.plantedOnDay).toBe(3);
      expect(f.inventory.count(SEED)).toBe(4);
      expect(f.events.at(-1)).toEqual({ type: 'CropPlanted', x: 4, y: 1, cropId: 'dracaena_tree' });
      expect(hasSoil(plot)).toBeFalse();
    });

    it('plants on tilled soil too, and then keeps the soil', () => {
      const f = setup();
      f.planting.till(0, 0);
      expect(f.planting.plant(0, 0, SEED).ok).toBeTrue();
      expect(f.grid.get(0, 0)!.crop!.onGrass).toBeUndefined();
      expect(hasSoil(f.grid.get(0, 0))).toBeTrue();
    });

    it('can be planted in winter, when no fruit tree can', () => {
      const f = setup({ season: 'winter' });
      expect(f.planting.plant(1, 1, SEED).ok).toBeTrue();
    });

    it('refuses a tile where an ornamental may not stand, and changes nothing', () => {
      const f = setup();
      expect(reasonOf(f.planting.plant(1, 4, SEED))).toBe('TILE_NOT_PLACEABLE');
      expect(f.grid.get(1, 4)!.state).toBe('untilled');
      expect(f.inventory.count(SEED)).toBe(5);
      expect(f.stats.energy).toBe(100);
    });

    it('refuses an occupied tile', () => {
      const f = setup();
      f.planting.plant(4, 0, SEED);
      expect(reasonOf(f.planting.plant(4, 0, SEED))).toBe('TILE_OCCUPIED');
    });

    it('refuses without a sapling, too low a level or energy', () => {
      expect(reasonOf(createFixture().planting.plant(0, 0, SEED))).toBe('NO_SEED_IN_INVENTORY');
      expect(reasonOf(setup({ level: 0 }).planting.plant(0, 0, SEED))).toBe('LEVEL_TOO_LOW');
      expect(reasonOf(setup({ energy: 0 }).planting.plant(0, 0, SEED))).toBe('INSUFFICIENT_ENERGY');
    });

    it('refuses a season the data leaves out', () => {
      const crops = [{ ...createFixture().registry.get('dracaena_tree')!, seasons: ['summer'] }];
      const f = createFixture({ crops, season: 'spring' });
      f.inventory.add(SEED, 1);
      expect(reasonOf(f.planting.plant(0, 0, SEED))).toBe('WRONG_SEASON');
    });

    it('lets the grid stand ornamentals wherever it can till when no placement rule is given', () => {
      const grid = new PlotGrid(3, 3, (x) => x === 0);
      expect(grid.isPlaceable(0, 0)).toBeTrue();
      expect(grid.isPlaceable(1, 0)).toBeFalse();
      expect(grid.isPlaceable(5, 0)).toBeFalse();
    });
  });

  describe('harvest and removal', () => {
    it('bears nothing: harvest refuses it and harvest all leaves it standing', () => {
      const f = setup();
      f.planting.plant(4, 0, SEED);
      expect(reasonOf(f.planting.harvest(4, 0))).toBe('NOT_HARVESTABLE');
      expect(f.planting.harvestAll()).toEqual([]);
      expect(f.grid.get(4, 0)!.crop).not.toBeNull();
    });

    it('leaves grass behind when removed from grass, and soil when removed from soil', () => {
      const f = setup();
      f.planting.plant(4, 0, SEED);
      plantAt(f, 0, 0, 'carrot');
      f.planting.removeCrop(0, 0);
      f.planting.plant(0, 0, SEED);

      expect(f.planting.removeCrop(4, 0).ok).toBeTrue();
      expect(f.planting.removeCrop(0, 0).ok).toBeTrue();
      expect(f.grid.get(4, 0)!.state).toBe('untilled');
      expect(f.grid.get(0, 0)!.state).toBe('tilled');
    });

    it('knows an ornamental from any other crop', () => {
      const f = setup();
      f.planting.plant(4, 0, SEED);
      plantAt(f, 0, 0, 'carrot');
      expect(isOrnamentalCrop(f.registry, f.grid.get(4, 0)!.crop)).toBeTrue();
      expect(isOrnamentalCrop(f.registry, f.grid.get(0, 0)!.crop)).toBeFalse();
      expect(isOrnamentalCrop(undefined, f.grid.get(4, 0)!.crop)).toBeFalse();
      expect(isOrnamentalCrop(f.registry, null)).toBeFalse();
    });
  });

  describe('moveCrop', () => {
    it('moves a tree from grass onto soil, giving the grass back and taking the soil', () => {
      const f = setup();
      f.planting.plant(4, 0, SEED);
      const tree = f.grid.get(4, 0)!.crop;
      f.planting.till(1, 1);

      expect(f.planting.moveCrop(4, 0, 1, 1).ok).toBeTrue();
      expect(f.grid.get(4, 0)!.state).toBe('untilled');
      expect(f.grid.get(4, 0)!.crop).toBeNull();
      expect(f.grid.get(1, 1)!.crop).toBe(tree);
      expect(f.grid.get(1, 1)!.crop!.onGrass).toBeUndefined();
      expect(f.events.at(-1)).toEqual({ type: 'CropMoved', fromX: 4, fromY: 0, x: 1, y: 1, cropId: 'dracaena_tree' });
    });

    it('moves a tree from soil onto grass outside the land, free of energy', () => {
      const f = setup();
      f.planting.till(0, 0);
      f.planting.plant(0, 0, SEED);
      const energy = f.stats.energy;

      expect(f.planting.moveCrop(0, 0, 4, 3).ok).toBeTrue();
      expect(f.grid.get(0, 0)!.state).toBe('tilled');
      expect(f.grid.get(4, 3)!.crop!.onGrass).toBeTrue();
      expect(f.stats.energy).toBe(energy);
    });

    it('refuses an occupied tile and changes nothing', () => {
      const f = setup();
      f.planting.plant(4, 0, SEED);
      plantAt(f, 0, 0, 'carrot');
      f.events.length = 0;
      expect(reasonOf(f.planting.moveCrop(4, 0, 0, 0))).toBe('TILE_OCCUPIED');
      expect(f.grid.get(4, 0)!.crop!.cropId).toBe('dracaena_tree');
      expect(f.events).toEqual([]);
    });

    it('refuses a tile where it may not stand', () => {
      const f = setup();
      f.planting.plant(4, 0, SEED);
      expect(reasonOf(f.planting.moveCrop(4, 0, 4, 4))).toBe('TILE_NOT_PLACEABLE');
      expect(f.grid.get(4, 0)!.crop).not.toBeNull();
    });

    it('moves nothing but ornamentals', () => {
      const f = setup();
      plantAt(f, 0, 0, 'carrot');
      expect(reasonOf(f.planting.moveCrop(0, 0, 1, 1))).toBe('NOT_MOVABLE');
      expect(reasonOf(f.planting.moveCrop(2, 2, 1, 1))).toBe('NO_CROP');
      expect(reasonOf(f.planting.moveCrop(0, 0, 9, 9))).toBe('OUT_OF_BOUNDS');
    });

    it('changes nothing when put back on its own tile', () => {
      const f = setup();
      f.planting.plant(4, 0, SEED);
      f.events.length = 0;
      expect(f.planting.moveCrop(4, 0, 4, 0).ok).toBeTrue();
      expect(f.grid.get(4, 0)!.crop!.onGrass).toBeTrue();
      expect(f.events).toEqual([]);
    });
  });

  describe('it never dies', () => {
    it('does not wither without water, nor when the seasons turn, and never grows', () => {
      const f = setup({ daysPerSeason: 2 });
      f.planting.plant(4, 0, SEED);
      for (let day = 0; day < 12; day++) f.growth.endDay();
      f.growth.tick();
      const tree = f.grid.get(4, 0)!.crop!;
      expect(tree.withered).toBeFalse();
      expect(tree.stageIndex).toBe(0);
    });

    it('is not watered (it needs no water)', () => {
      const f = setup();
      f.planting.plant(4, 0, SEED);
      expect(f.watering.waterAll()).toBe(0);
      expect(f.grid.get(4, 0)!.watered).toBeFalse();
    });

    it('gets no pests', () => {
      const f = setup({ season: 'summer' });
      new PestService({ ...f, rng: new SeededRng(1), config: { ...PestConfig, spawnChance: 1e9 } });
      f.planting.plant(4, 0, SEED);
      plantAt(f, 0, 0, 'apple_tree');
      [...f.grid.plots()].forEach((plot) => (plot.watered = plot.crop !== null));
      f.growth.endDay();
      expect(f.grid.get(4, 0)!.crop!.pestDays).toBeUndefined();
      expect(f.grid.get(0, 0)!.crop!.pestDays).toBe(0);
    });

    it('needs no net against a storm, and a storm never picks it', () => {
      const f = setup();
      const covers = new StormCoverService({ ...f, forecast: { stormComing: true }, registry: f.registry });
      f.planting.plant(4, 0, SEED);
      expect(covers.uncoveredCount).toBe(0);

      f.storm.start(f.calendar.currentDay);
      expect(f.storm.state?.doomed ?? []).toEqual([]);
    });
  });

  describe('save', () => {
    let logger: jasmine.SpyObj<SaveLogger>;
    beforeEach(() => (logger = jasmine.createSpyObj<SaveLogger>('logger', ['warn', 'error'])));

    it('keeps a tree on grass outside the land through a save', () => {
      const f = setup();
      f.planting.plant(4, 2, SEED);
      const g = setup();
      load(JSON.parse(JSON.stringify(serialize(f.grid))), g.grid, g.registry, logger);
      expect(g.grid.get(4, 2)!.crop!.onGrass).toBeTrue();
      expect(g.grid.get(4, 2)!.state).toBe('planted');
      expect(logger.error).not.toHaveBeenCalled();
    });

    it('clears a saved tree that stands where it may no longer stand', () => {
      const f = setup({ isPlaceable: () => true });
      f.planting.plant(4, 4, SEED);
      const g = setup();
      const report = load(serialize(f.grid), g.grid, g.registry, logger);
      expect(g.grid.get(4, 4)!.state).toBe('untilled');
      expect(report.repairs.length).toBe(1);
    });

    it('drops onGrass from a crop that is not an ornamental', () => {
      const f = setup();
      plantAt(f, 0, 0, 'carrot');
      const data = serialize(f.grid);
      data.plots[0].crop!.onGrass = true;
      const g = setup();
      load(data, g.grid, g.registry, logger);
      expect(g.grid.get(0, 0)!.crop!.onGrass).toBeUndefined();
      expect(logger.warn).toHaveBeenCalled();
    });

    it('gives the grass back when a saved tree on grass is broken', () => {
      const f = setup();
      f.planting.plant(4, 1, SEED);
      const data = serialize(f.grid);
      data.plots[0].crop!.stageIndex = 7;
      const g = setup();
      load(data, g.grid, g.registry, logger);
      expect(g.grid.get(4, 1)!.state).toBe('untilled');
    });
  });
});
