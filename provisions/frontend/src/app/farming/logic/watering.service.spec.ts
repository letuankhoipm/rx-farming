import { createFixture, plantAt } from '../testing/farming-test-kit';

describe('WateringService.waterAll', () => {
  it('waters every crop for free and emits PlotWatered for each', () => {
    const f = createFixture();
    plantAt(f, 0, 0, 'carrot');
    plantAt(f, 2, 1, 'carrot');
    const energy = f.stats.energy;
    f.events.length = 0;

    expect(f.watering.waterAll()).toBe(2);

    expect(f.grid.get(0, 0)!.watered).toBeTrue();
    expect(f.grid.get(2, 1)!.watered).toBeTrue();
    expect(f.stats.energy).toBe(energy);
    expect(f.events).toEqual([
      { type: 'PlotWatered', x: 0, y: 0 },
      { type: 'PlotWatered', x: 2, y: 1 },
    ]);
  });

  it('leaves untilled and empty tilled plots dry', () => {
    const f = createFixture();
    f.planting.till(0, 0);

    expect(f.watering.waterAll()).toBe(0);
    expect([...f.grid.plots()].some((plot) => plot.watered)).toBeFalse();
  });

  it('skips withered crops', () => {
    const f = createFixture();
    plantAt(f, 0, 0, 'carrot');
    f.grid.get(0, 0)!.crop!.withered = true;

    expect(f.watering.waterAll()).toBe(0);
    expect(f.grid.get(0, 0)!.watered).toBeFalse();
  });

  it('announces a crop again on the next round even when it is still wet', () => {
    const f = createFixture();
    plantAt(f, 0, 0, 'carrot');
    f.watering.waterAll();
    f.events.length = 0;

    expect(f.watering.waterAll()).toBe(1);
    expect(f.events).toEqual([{ type: 'PlotWatered', x: 0, y: 0 }]);
  });
});
