import { ClimbingVisualDefinition, CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { supportFrame, vineLeaves } from '@render/assets/plant/climbing-geometry.func';
import { dragonFruitSize, paintBloom, paintClimbers, paintDragonFruit, paintRibs, ribStems } from '@render/assets/plant/cactus-painter';
import { countPixels as count, spanOf } from '@render/tests/kits/climbing-test-kit';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { leafTones, PIXEL_OUTLINE, stemTones, woodTones } from '@render/assets/pixel-palette';
import { paintSupport, paintVineLeaves } from '@render/assets/plant/vine-painter';

const channels = (c: number) => ({ r: (c >> 16) & 255, g: (c >> 8) & 255, b: c & 255 });

describe('cactus painter (dragon fruit)', () => {
  const k = 2;
  const unitPx = 32;
  const visual = new CropRegistry([...DEFAULT_CROPS]).get('dragon_fruit_plant')!.visual as ClimbingVisualDefinition;
  const { support, leaf } = visual;
  const tones = leafTones(leaf.color);

  describe('its support', () => {
    const draw = () => {
      const { width, height } = supportFrame(visual, unitPx);
      const px = new PixelCanvas(width * k, height * k);
      paintSupport(px, k, visual, unitPx, 5);
      return px;
    };

    it('carries a ring as wide as its radius near the top of a post as thick as the data', () => {
      const px = draw();
      const widest = Math.max(...Array.from({ length: px.height / 2 }, (_, row) => spanOf(px, { row })));

      expect(widest).toBeGreaterThanOrEqual(support.ring.radius * 2 * unitPx * k - 2);
      expect(Math.abs(spanOf(px, { row: px.height - 1 }) - support.width * unitPx * k)).toBeLessThanOrEqual(2);
    });

    it('cracks the concrete', () => {
      expect(count(draw(), (color) => color === woodTones(support.color).crevice)).toBeGreaterThan(5);
    });
  });

  it('grows no real leaves', () => {
    const px = new PixelCanvas(160, 140);
    const leaves = vineLeaves(visual, 'mature', { width: 80, height: 70, x: 0, y: 0 }, unitPx, 3);

    expect(leaves.length).toBeGreaterThan(0);
    paintVineLeaves(px, k, leaf, leaves, { origin: { x: 0, y: 0 }, stem: visual.trunk.color });
    expect(count(px)).toBe(0);
  });

  describe('ribStems', () => {
    const fruit = [{ x: -0.6, y: 0.6 }, { x: 0.6, y: 0.7 }];

    it('ends the first stems where fruit hangs, so fruit always sits on one', () => {
      expect(ribStems(leaf, 5, fruit).slice(0, 2)).toEqual(fruit.map((tip) => ({ ...tip, front: false })));
    });

    it('passes the front share of them over the fruit, never one that carries fruit', () => {
      expect(ribStems({ frontRatio: 0.15 }, 9, fruit).filter((s) => s.front).length).toBe(1);
      expect(ribStems({ frontRatio: 0 }, 9, fruit).some((s) => s.front)).toBeFalse();
      expect(ribStems({ frontRatio: 0.4 }, 2, fruit).some((s) => s.front)).toBeFalse();
    });
  });

  describe('paintRibs', () => {
    const stem = (over: Partial<typeof leaf> = {}, detail = k) => {
      const px = new PixelCanvas(70 * detail, 52 * detail);
      paintRibs(px, detail, tones, [{ x: 0.8, y: 0.9, front: false }], { leaf: { ...leaf, ...over }, unitPx, seed: 3 });
      return px;
    };

    it('runs exactly three tones along a stem, lit to dark, plus its contour and spines', () => {
      const px = stem();
      const faces = new Set<number>();
      count(px, (color) => faces.add(color) !== undefined);

      expect([tones.light, tones.mid, tones.dark].every((tone) => faces.has(tone))).toBeTrue();
      expect(faces.size).toBe(5);
    });

    it('dots a brown spine in the notches', () => {
      const spines = count(stem(), (color) => channels(color).r > channels(color).g);

      expect(spines).toBeGreaterThan(5);
      expect(spines).toBeLessThan(40);
    });

    it('scallops the edges only when serrated, and only where there are texels for it', () => {
      expect(count(stem({ serrated: true }))).toBeLessThan(count(stem({ serrated: false })));
      expect(count(stem({ serrated: true }, 1))).toBe(count(stem({ serrated: false }, 1)));
    });

    it('falls from the support to its tip on its own side', () => {
      const px = stem();
      const bottom = Math.max(...Array.from({ length: px.height }, (_, y) => (count(px, (_c, _x, py) => py === y) > 0 ? y : 0)));

      expect(count(px, (_, x) => x < px.width / 2 - 2)).toBe(0);
      expect(bottom).toBeGreaterThan(px.height * 0.85);
    });

    it('draws dead stems thinner', () => {
      const dry = new PixelCanvas(140, 104);
      paintRibs(dry, k, tones, [{ x: 0.8, y: 0.9, front: false }], { leaf, unitPx, seed: 3, limp: true });

      expect(count(dry)).toBeLessThan(count(stem()));
    });
  });

  it('climbs the post with one stem as a seedling and two later', () => {
    const climb = (stems: number) => {
      const px = new PixelCanvas(40, 80);
      paintClimbers(px, k, stemTones(visual.trunk.color), { post: 10, thickness: 3, count: stems, seed: 1 });
      return count(px);
    };

    expect(climb(1)).toBeGreaterThan(0);
    expect(climb(2)).toBeGreaterThan(climb(1));
  });

  describe('paintDragonFruit', () => {
    const fruit = (color: number) => {
      const { width, height } = dragonFruitSize(10, 1);
      const px = new PixelCanvas(width * k, height * k);
      paintDragonFruit(px, k, color, 1);
      return px;
    };
    const isGreen = (c: number) => channels(c).g > channels(c).r && channels(c).g > channels(c).b;

    it('is a pink oval with green scale points on both sides and at its tip', () => {
      const px = fruit(0xe0306e);

      expect(count(px, (c) => c === 0xe0306e)).toBeGreaterThan(20);
      expect(count(px, (c, x, y) => isGreen(c) && x < px.width * 0.2 && y > k * 2)).toBeGreaterThan(0);
      expect(count(px, (c, x, y) => isGreen(c) && x > px.width * 0.8 && y > k * 2)).toBeGreaterThan(0);
      expect(count(px, (c, _x, y) => isGreen(c) && y > px.height * 0.85)).toBeGreaterThan(0);
    });

    it('is green all over while unripe', () => {
      expect(count(fruit(0x6fae4a), (c) => channels(c).r > channels(c).g)).toBe(0);
    });

    it('grows with the stalk, not at its cost', () => {
      expect(dragonFruitSize(10, 4).height - dragonFruitSize(10, 1).height).toBe(3);
    });
  });

  it('paints a pale many-petalled flower with a yellow heart', () => {
    const px = new PixelCanvas(20, 20);
    paintBloom(px, k, 0xfbf6e6);

    expect(count(px, (c) => c === 0xfbf6e6)).toBeGreaterThan(20);
    expect(px.get(10, 10)).toBe(0xf2cf4a);
    expect(count(px, (c) => c === PIXEL_OUTLINE)).toBe(0);
  });
});
