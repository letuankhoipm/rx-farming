import { createSeededRandom, grassVariant, hash, hashString, hashUnit } from '@core/graphics/seeded-random.func';

describe('seeded random', () => {
  it('hash is deterministic and varies with seed and coordinates', () => {
    expect(hash(1, 2, 3)).toBe(hash(1, 2, 3));
    expect(hash(1, 2, 3)).not.toBe(hash(2, 2, 3));
    expect(hash(1, 2, 3)).not.toBe(hash(1, 3, 2));
  });

  it('grassVariant stays within the variant count and uses every variant', () => {
    const seen = new Set<number>();
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 24; x++) {
        const v = grassVariant(1337, x, y, 4);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(4);
        expect(v).toBe(grassVariant(1337, x, y, 4));
        seen.add(v);
      }
    }
    expect(seen.size).toBe(4);
  });

  it('hashUnit is in [0, 1) and salt changes the value', () => {
    const a = hashUnit(5, 1, 1);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1);
    expect(hashUnit(5, 1, 1, 1)).not.toBe(a);
  });

  it('hashString is stable and distinguishes ids', () => {
    expect(hashString('carrot')).toBe(hashString('carrot'));
    expect(hashString('carrot')).not.toBe(hashString('potato'));
  });

  it('createSeededRandom replays the same sequence for the same seed', () => {
    const a = createSeededRandom(9);
    const b = createSeededRandom(9);
    const seqA = [a(), a(), a()];
    expect(seqA).toEqual([b(), b(), b()]);
    seqA.forEach((n) => {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    });
  });
});
