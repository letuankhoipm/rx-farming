import { RenderConfig } from '@render/config/render.config';
import { decorFor, decorKey, tileKey } from '@render/assets/decor.func';

describe('decor', () => {
  it('is deterministic per tile and seed', () => {
    for (let i = 0; i < 20; i++) {
      expect(decorFor(1337, i, 3, RenderConfig)).toEqual(decorFor(1337, i, 3, RenderConfig));
    }
  });

  it('places roughly the configured share of tufts and flowers', () => {
    let tufts = 0;
    let flowers = 0;
    const total = 64 * 64;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const d = decorFor(RenderConfig.worldSeed, x, y, RenderConfig);
        if (d?.kind === 'tuft') tufts++;
        if (d?.kind === 'flower') flowers++;
      }
    }
    expect(tufts / total).toBeGreaterThan(RenderConfig.tuftChance * 0.7);
    expect(tufts / total).toBeLessThan(RenderConfig.tuftChance * 1.3);
    expect(flowers / total).toBeGreaterThan(RenderConfig.flowerChance * 0.5);
    expect(flowers / total).toBeLessThan(RenderConfig.flowerChance * 1.5);
  });

  it('keeps variants and offsets in range and builds texture keys', () => {
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const d = decorFor(5, x, y, RenderConfig);
        if (!d) continue;
        const max = d.kind === 'flower' ? RenderConfig.flowerVariants : RenderConfig.tuftVariants;
        expect(d.variant).toBeLessThan(max);
        expect(d.offsetX).toBeGreaterThan(0);
        expect(d.offsetX).toBeLessThan(1);
        expect(decorKey(d)).toBe(`grass_decor_${d.kind}_${d.variant}`);
      }
    }
  });

  it('builds tile keys', () => {
    expect(tileKey(3, 4)).toBe('3,4');
  });
});
