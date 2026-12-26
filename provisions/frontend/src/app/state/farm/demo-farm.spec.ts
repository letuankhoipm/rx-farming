import { buildSeedOptions } from '@core/functions/seed-option.func';
import { createDemoFarm, restoreFarm, snapshotFarm } from './demo-farm';

describe('createDemoFarm', () => {
  it('starts with one empty 8 x 8 field of soil ready to sow, grass everywhere else, and no name on the ground', () => {
    const { grid, blocks, labels } = createDemoFarm();
    const soil = [...grid.plots()].filter((plot) => plot.state !== 'untilled');

    expect([...grid.plots()].filter((plot) => plot.crop)).toEqual([]);
    expect(soil.length).toBe(64);
    expect(soil.every((plot) => plot.state === 'tilled' && !plot.watered && blocks.tileAccess(plot.x, plot.y) === 'available')).toBeTrue();
    expect(labels).toEqual([]);
  });

  it('turns the grass of a block into soil when it is unlocked, and back into grass when it is locked again', () => {
    const { grid, blocks } = createDemoFarm();
    const soilCount = () => [...grid.plots()].filter((plot) => plot.state === 'tilled').length;

    blocks.unlockPlotBlock('block-1-0');
    expect(soilCount()).toBe(128);
    blocks.lockPlotBlock('block-1-0');
    expect(soilCount()).toBe(64);
  });

  it('starts on day 1', () => {
    expect(createDemoFarm().calendar.currentDay).toBe(1);
  });

  it('gives every crop the same starter seeds for the seeding modal', () => {
    const { registry, inventory } = createDemoFarm();
    const options = buildSeedOptions(registry, inventory);

    expect(options.length).toBe(registry.all().length);
    expect(options.every((option) => option.count === 5)).toBeTrue();
    expect(options.find((o) => o.cropId === 'orange_tree')).toEqual(
      jasmine.objectContaining({ seedItemId: 'orange_sapling', label: 'Orange Tree', count: 5 }),
    );
  });

  it('keeps the split-stone paths between blocks free: they are never soil and cannot be tilled or sown', () => {
    const { grid, blocks, planting } = createDemoFarm();

    expect(blocks.tileAccess(28, 20)).toBe('path');
    expect(grid.get(28, 20)!.state).toBe('untilled');
    expect(planting.till(28, 20)).toEqual({ ok: false, reason: 'TILE_NOT_TILLABLE' });
    blocks.unlockPlotBlock('block-1-0');
    expect(grid.get(28, 20)!.state).toBe('untilled');
  });

  describe('saves', () => {
    const quiet = () => jasmine.createSpyObj('logger', ['warn', 'error']);
    const soilCount = (farm: ReturnType<typeof createDemoFarm>) => [...farm.grid.plots()].filter((plot) => plot.state === 'tilled').length;

    it('brings back the unlocked blocks with their soil and what grows on it', () => {
      const farm = createDemoFarm();
      farm.blocks.unlockPlotBlock('block-2-1');
      const seed = farm.registry.all().find((crop) => crop.seasons.includes(farm.calendar.currentSeason))!.seedItemId;
      expect(farm.planting.plant(38, 25, seed).ok).toBeTrue();

      const copy = createDemoFarm();
      expect(restoreFarm(copy, snapshotFarm(farm), quiet())).toBeTrue();

      expect(copy.blocks.toSave()).toEqual({ unlocked: ['block-0-0', 'block-2-1'] });
      expect(copy.grid.get(38, 25)!.crop?.cropId).toBe(farm.grid.get(38, 25)!.crop!.cropId);
      expect(soilCount(copy)).toBe(127);
    });

    it('prepares the soil of open blocks for a save from before fields existed (grass there)', () => {
      const copy = createDemoFarm();
      expect(restoreFarm(copy, { version: 3, plots: [] }, quiet())).toBeTrue();
      expect(soilCount(copy)).toBe(64);
    });

    it('starts a new game, with its field of soil, when the save cannot be read at all', () => {
      const logger = quiet();
      const copy = createDemoFarm();
      copy.blocks.unlockPlotBlock('block-1-0');
      const broken = {
        get blocks(): never {
          throw new Error('broken');
        },
      };

      expect(restoreFarm(copy, broken, logger)).toBeFalse();
      expect(logger.error).toHaveBeenCalled();
      expect(copy.blocks.toSave()).toEqual({ unlocked: ['block-0-0'] });
      expect(soilCount(copy)).toBe(64);
    });

    it('clears a plot that a save from before the paths has on what is now a path', () => {
      const logger = quiet();
      const copy = createDemoFarm();
      const save = { version: 4, plots: [{ x: 28, y: 20, state: 'tilled', watered: false, crop: null }], blocks: { unlocked: ['block-0-0', 'block-1-0'] } };

      expect(restoreFarm(copy, save, logger)).toBeTrue();
      expect(copy.grid.get(28, 20)!.state).toBe('untilled');
      expect(logger.error).toHaveBeenCalledWith(jasmine.stringContaining('(28, 20)'));
    });

    it('keeps a new game for no save at all', () => {
      const copy = createDemoFarm();
      expect(restoreFarm(copy, null, quiet())).toBeFalse();
      expect(soilCount(copy)).toBe(64);
    });
  });
});
