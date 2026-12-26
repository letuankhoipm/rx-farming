import { createSeededRandom } from '@core/graphics/seeded-random.func';
import { boltRuns, flashLevel, precipitationKey, windLeafKey } from '@render/assets/weather.func';

describe('weather helpers', () => {
  it('flashes at most twice per strike and is dark before and after', () => {
    const levels = Array.from({ length: 200 }, (_, i) => flashLevel(i / 200));
    const rises = levels.filter((level, i) => level > (i === 0 ? 0 : levels[i - 1])).length;
    expect(rises).toBe(2);
    expect(Math.max(...levels)).toBeLessThanOrEqual(1);
    expect([flashLevel(-0.1), flashLevel(1)]).toEqual([0, 0]);
  });

  it('draws a connected bolt from the top down all rows, with branches', () => {
    const runs = boltRuns(80, createSeededRandom(3));
    const trunk = runs.slice(0, 80);
    expect(trunk.map((run) => run.y)).toEqual(Array.from({ length: 80 }, (_, y) => y));
    trunk.slice(1).forEach((run, i) => {
      const above = trunk[i];
      expect(run.x <= above.x + above.width - 1 && above.x <= run.x + run.width - 1).toBeTrue();
    });
    expect(runs.length).toBe(120);
    expect(Math.max(...runs.map((run) => run.y))).toBe(79);
    expect(boltRuns(0, Math.random)).toEqual([]);
  });

  it('names the textures', () => {
    expect(precipitationKey('storm')).toBe('fx_storm');
    expect([0, 1, 2].map(windLeafKey)).toEqual(['fx_wind_leaf_0', 'fx_wind_leaf_1', 'fx_wind_leaf_0']);
  });
});
