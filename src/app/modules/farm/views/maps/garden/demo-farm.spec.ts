import { buildSeedOptions } from '@core/functions/seed-option.func';
import { createDemoFarm } from './demo-farm';

describe('createDemoFarm', () => {
  it('starts with an empty field: no crop, nothing tilled, no name on the ground', () => {
    const { grid, labels } = createDemoFarm();

    expect(grid.plots.filter((plot) => plot.crop)).toEqual([]);
    expect(grid.plots.filter((plot) => plot.state !== 'untilled')).toEqual([]);
    expect(labels).toEqual([]);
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
});
