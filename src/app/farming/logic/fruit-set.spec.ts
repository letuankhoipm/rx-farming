import { FruitSetDefinition } from '../model/types';
import { Rng } from '../ports/ports';
import { SeededRng } from '../ports/in-memory';
import { DEFAULT_CROP_DATA } from '../testing/farming-test-kit';
import { rollFruitSet } from './fruit-set';

/** Always rolls `value` (clamped into the asked range). */
const fixed = (value: number): Rng => ({ int: (min, max) => Math.min(max, Math.max(min, value)) });

describe('rollFruitSet', () => {
  const set: FruitSetDefinition = {
    min: 1,
    max: 4,
    perFruit: 10,
    season: { summer: 1, winter: -1 },
    weather: { rainy: 1, stormy: -1, snowy: -1 },
  };

  it('rolls within [min, max] when the season and weather add nothing', () => {
    const rng = new SeededRng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) seen.add(rollFruitSet(set, 'spring', 'sunny', rng));
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
  });

  it('adds the season shift and the weather shift to the roll', () => {
    expect(rollFruitSet(set, 'summer', 'sunny', fixed(2))).toBe(3);
    expect(rollFruitSet(set, 'spring', 'rainy', fixed(2))).toBe(3);
    expect(rollFruitSet(set, 'summer', 'rainy', fixed(2))).toBe(4);
    expect(rollFruitSet(set, 'winter', 'sunny', fixed(3))).toBe(2);
  });

  it('never goes above max, however good the season and weather', () => {
    expect(rollFruitSet(set, 'summer', 'rainy', fixed(4))).toBe(4);
  });

  it('never goes below min, however bad the season and weather', () => {
    expect(rollFruitSet(set, 'winter', 'snowy', fixed(1))).toBe(1);
  });

  it('counts only the season when there is no weather source', () => {
    expect(rollFruitSet(set, 'summer', undefined, fixed(2))).toBe(3);
  });

  it('treats a season or weather missing from the data, or no shift table at all, as 0', () => {
    expect(rollFruitSet(set, 'autumn', 'cloudy', fixed(2))).toBe(2);
    expect(rollFruitSet({ min: 1, max: 4, perFruit: 10 }, 'summer', 'rainy', fixed(2))).toBe(2);
  });

  it('gives the banana 1 to 4 bunches of 10, more in a rainy summer and fewer in a snowy winter', () => {
    const banana = DEFAULT_CROP_DATA.find((c) => c.id === 'banana_tree')!.fruitSet!;
    expect([banana.min, banana.max, banana.perFruit]).toEqual([1, 4, 10]);
    expect(rollFruitSet(banana, 'summer', 'rainy', fixed(2))).toBeGreaterThan(rollFruitSet(banana, 'spring', 'sunny', fixed(2)));
    expect(rollFruitSet(banana, 'winter', 'snowy', fixed(2))).toBeLessThan(rollFruitSet(banana, 'spring', 'sunny', fixed(2)));
  });
});
