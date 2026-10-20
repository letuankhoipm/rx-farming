import { buildSeedOptions } from '@core/functions/seed-option.func';
import { createDemoFarm } from './demo-farm';

describe('createDemoFarm', () => {
  it('starts with a fully grown example orange tree', () => {
    const { grid, registry, calendar } = createDemoFarm();
    const plot = grid.get(11, 7)!;
    const orange = registry.get('orange_tree')!;

    expect(plot.state).toBe('planted');
    expect(plot.crop?.cropId).toBe('orange_tree');
    expect(plot.crop?.stageIndex).toBe(orange.stages.length - 1);
    expect(plot.crop?.withered).toBeFalse();
    expect(calendar.currentDay).toBe(1);
  });

  it('keeps the orange sapling stock for the seeding modal after planting the example', () => {
    const { registry, inventory } = createDemoFarm();
    const options = buildSeedOptions(registry, inventory);

    expect(options.find((o) => o.cropId === 'orange_tree')).toEqual(
      jasmine.objectContaining({ seedItemId: 'orange_sapling', label: 'Orange Tree', count: 5 }),
    );
  });
});
