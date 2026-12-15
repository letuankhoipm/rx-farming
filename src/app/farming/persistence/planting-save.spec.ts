import { PlotGrid } from '../model/plot-grid';
import { CropRegistry } from '../logic/crop-registry';
import { createFixture, DEFAULT_CROP_DATA, plantAt, waterAllAndEndDay } from '../testing/farming-test-kit';
import { load, migrate, PLANTING_SAVE_VERSION, PlantingSaveData, SaveLogger, serialize } from './planting-save';

describe('planting save', () => {
  const registry = new CropRegistry(DEFAULT_CROP_DATA);
  let logger: jasmine.SpyObj<SaveLogger>;
  let grid: PlotGrid;

  beforeEach(() => {
    logger = jasmine.createSpyObj<SaveLogger>('logger', ['warn', 'error']);
    grid = new PlotGrid(3, 3);
  });

  const blob = (plots: unknown[]): PlantingSaveData => ({ version: 1, plots: plots as PlantingSaveData['plots'] });

  it('stores only non-default plots with a version', () => {
    const f = createFixture({ width: 3, height: 3 });
    f.planting.till(1, 1);
    const data = serialize(f.grid);
    expect(data.version).toBe(PLANTING_SAVE_VERSION);
    expect(data.plots).toEqual([{ x: 1, y: 1, state: 'tilled', watered: false, crop: null }]);
  });

  it('round-trips every field exactly through JSON (edge 11)', () => {
    const f = createFixture({ width: 3, height: 3 });
    plantAt(f, 0, 0, 'carrot');
    plantAt(f, 1, 0, 'berry');
    plantAt(f, 2, 2, 'carrot');
    f.planting.till(0, 2);
    waterAllAndEndDay(f, 3);
    f.planting.harvest(1, 0); // berry regrows → requiredDaysOverride set
    f.grid.get(2, 2)!.crop!.withered = true;
    f.grid.get(0, 2)!.watered = true;

    const json = JSON.stringify(serialize(f.grid));
    const restored = new PlotGrid(3, 3);
    const report = load(JSON.parse(json), restored, f.registry, logger);

    expect(report.repairs).toEqual([]);
    expect(restored.plots).toEqual(f.grid.plots);
    expect(restored.get(1, 0)!.crop!.requiredDaysOverride).toBe(2);
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('clears the crop when its cropId no longer exists, without crashing (edge 12)', () => {
    const crop = { cropId: 'turnip', stageIndex: 0, daysInStage: 0, consecutiveDryDays: 0, withered: false, plantedOnDay: 1, harvestsDone: 0 };
    const report = load(blob([{ x: 0, y: 0, state: 'planted', watered: true, crop }]), grid, registry, logger);

    expect(grid.get(0, 0)).toEqual({ x: 0, y: 0, state: 'tilled', watered: true, crop: null });
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(report.repairs.length).toBe(1);
  });

  it('repairs invalid crops by clearing them', () => {
    const base = { cropId: 'carrot', stageIndex: 0, daysInStage: 0, consecutiveDryDays: 0, withered: false, plantedOnDay: 1, harvestsDone: 0 };
    const report = load(
      blob([
        { x: 0, y: 0, state: 'planted', watered: false, crop: { ...base, stageIndex: 9 } },
        { x: 1, y: 0, state: 'planted', watered: false, crop: { ...base, stageIndex: 1.5 } },
        { x: 2, y: 0, state: 'planted', watered: false, crop: { ...base, daysInStage: -1 } },
      ]),
      grid,
      registry,
      logger,
    );

    for (const x of [0, 1, 2]) expect(grid.get(x, 0)).toEqual({ x, y: 0, state: 'tilled', watered: false, crop: null });
    expect(report.repairs.length).toBe(3);
    expect(logger.error).toHaveBeenCalledTimes(3);
  });

  it('keeps a valid fruitCount, and drops an invalid one without clearing the crop', () => {
    const base = { cropId: 'banana_tree', stageIndex: 2, daysInStage: 0, consecutiveDryDays: 0, withered: false, plantedOnDay: 1, harvestsDone: 0 };
    const report = load(
      blob([
        { x: 0, y: 0, state: 'planted', watered: false, crop: { ...base, fruitCount: 3 } },
        { x: 1, y: 0, state: 'planted', watered: false, crop: { ...base, fruitCount: -1 } },
        { x: 2, y: 0, state: 'planted', watered: false, crop: { ...base, fruitCount: 'many' } },
      ]),
      grid,
      registry,
      logger,
    );

    expect(grid.get(0, 0)!.crop!.fruitCount).toBe(3);
    for (const x of [1, 2]) {
      expect(grid.get(x, 0)!.crop).not.toBeNull();
      expect('fruitCount' in grid.get(x, 0)!.crop!).toBeFalse();
    }
    expect(report.repairs.length).toBe(2);
    expect(logger.warn).toHaveBeenCalledTimes(2);
  });

  it('repairs state/crop mismatches and impossible flags', () => {
    const crop = { cropId: 'carrot', stageIndex: 0, daysInStage: 0, consecutiveDryDays: 0, withered: false, plantedOnDay: 1, harvestsDone: 0 };
    const report = load(
      blob([
        { x: 0, y: 0, state: 'planted', watered: false, crop: null },
        { x: 1, y: 0, state: 'tilled', watered: false, crop },
        { x: 2, y: 0, state: 'untilled', watered: true, crop: null },
        { x: 0, y: 1, state: 'bogus', watered: false, crop: null },
        { x: 0, y: 2, state: 'tilled', watered: false },
      ]),
      grid,
      registry,
      logger,
    );

    expect(grid.get(0, 0)!.state).toBe('tilled');
    expect(grid.get(1, 0)).toEqual({ x: 1, y: 0, state: 'tilled', watered: false, crop: null });
    expect(grid.get(2, 0)!.watered).toBeFalse();
    expect(grid.get(0, 1)!.state).toBe('untilled');
    expect(grid.get(0, 2)!.state).toBe('tilled');
    expect(report.repairs.length).toBe(3);
  });

  it('skips plots outside the grid and resets existing state before loading', () => {
    grid.get(2, 2)!.state = 'tilled';
    const report = load(blob([{ x: 7, y: 7, state: 'tilled', watered: false, crop: null }]), grid, registry, logger);
    expect(report.repairs.length).toBe(1);
    expect(grid.get(2, 2)!.state).toBe('untilled');
  });

  it('rejects blobs that are not saves, or come from a newer version', () => {
    for (const bad of [null, 'x', {}, { version: 1 }, { plots: [] }]) {
      expect(() => load(bad, grid, registry, logger)).toThrowError('Invalid planting save data');
    }
    expect(() => load({ version: 2, plots: [] }, grid, registry, logger)).toThrowError(/Unsupported planting save version 2/);
  });

  it('migrate is an identity hook for v1', () => {
    const data = blob([]);
    expect(migrate(data)).toBe(data);
  });

  it('logs to the console by default', () => {
    const error = spyOn(console, 'error');
    load(blob([{ x: 9, y: 9, state: 'tilled', watered: false, crop: null }]), grid, registry);
    expect(error).toHaveBeenCalledTimes(1);
  });
});
