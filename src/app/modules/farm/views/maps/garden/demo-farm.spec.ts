import { buildSeedOptions } from '@core/functions/seed-option.func';
import { createDemoFarm, DEV_GRID } from './demo-farm';

describe('createDemoFarm', () => {
  it('can start with the 12-plot dev grid, leaving out the example trees that do not fit', () => {
    const { grid } = createDemoFarm(DEV_GRID);

    expect(grid.plots.length).toBe(12);
    expect(grid.plots.every((plot) => !plot.crop)).toBeTrue();
  });

  it('starts with a fully grown example orange tree', () => {
    const { grid, registry, calendar } = createDemoFarm();
    const plot = grid.get(10, 4)!;
    const orange = registry.get('orange_tree')!;

    expect(plot.state).toBe('planted');
    expect(plot.crop?.cropId).toBe('orange_tree');
    expect(plot.crop?.stageIndex).toBe(orange.stages.length - 1);
    expect(plot.crop?.withered).toBeFalse();
    expect(calendar.currentDay).toBe(1);
  });

  it('starts with a fully grown example banana tree', () => {
    const { grid, registry } = createDemoFarm();
    const plot = grid.get(13, 4)!;

    expect(plot.crop?.cropId).toBe('banana_tree');
    expect(plot.crop?.stageIndex).toBe(registry.get('banana_tree')!.stages.length - 1);
    expect(plot.crop?.withered).toBeFalse();
  });

  it('starts with a fully grown example tomato plant', () => {
    const { grid, registry } = createDemoFarm();
    const plot = grid.get(16, 4)!;

    expect(plot.crop?.cropId).toBe('tomato_plant');
    expect(plot.crop?.stageIndex).toBe(registry.get('tomato_plant')!.stages.length - 1);
    expect(plot.crop?.withered).toBeFalse();
  });

  it('keeps the orange sapling stock for the seeding modal after planting the example', () => {
    const { registry, inventory } = createDemoFarm();
    const options = buildSeedOptions(registry, inventory);

    expect(options.find((o) => o.cropId === 'orange_tree')).toEqual(
      jasmine.objectContaining({ seedItemId: 'orange_sapling', label: 'Orange Tree', count: 5 }),
    );
  });
});
