import { BLOOM_FORMS, BloomForm, Ripeness } from '@farming/index';
import { Graphics } from 'pixi.js';
import { BloomHead, bloomSize, fallenBloomSize, FlowerStem, flowerStemExtent, hasFrontLeaf, paintBasalLeaves, paintBloom, paintFallenBloom, paintFlowerStem, paintWitheredFlower } from '@render/assets/plant/flower-painter';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { barkTones, FADED_LEAF, leafTones, petalTones, stemTones } from '@render/assets/pixel-palette';
import { countPixels, spanOf } from '@render/tests/kits/climbing-test-kit';

describe('flower painter', () => {
  const petals = petalTones(0xd8283c);
  const sepal = stemTones(0x5b9a52);
  const leaves = leafTones(0x4f9a62);
  const stem: FlowerStem = { size: 9, stalk: 29, thickness: 2.5, lean: 0 };
  const isPetal = (color: number) => Object.values(petals).includes(color);
  const isGreen = (color: number) => [sepal.light, sepal.mid, sepal.shadow].includes(color);

  const head = (form: BloomForm, ripeness: Ripeness, over: Partial<BloomHead> = {}): BloomHead => ({ form, ripeness, petals: 6, tones: petals, sepal, ...over });

  /** A head standing on the bottom edge of a canvas just large enough for it. */
  const bloom = (form: BloomForm, ripeness: Ripeness, k = 2, over: Partial<BloomHead> = {}): PixelCanvas => {
    const { width, height } = bloomSize(form, ripeness, 9);
    const px = new PixelCanvas(width * k, height * k);
    paintBloom(px, k, head(form, ripeness, over), { x: px.width / 2, y: px.height, angle: 0, width: px.width, height: px.height });
    return px;
  };

  const flower = (lean: number, ripeness: Ripeness = 'ripe', k = 2): PixelCanvas => {
    const size = flowerStemExtent({ ...stem, lean }, 'cup', ripeness);
    const px = new PixelCanvas(size.width * k, size.height * k);
    paintFlowerStem(px, k, { ...stem, lean }, head('cup', ripeness));
    return px;
  };

  const tuft = (over: Partial<Parameters<typeof paintBasalLeaves>[3]> = {}, k = 2): PixelCanvas => {
    const px = new PixelCanvas(29 * k, 38 * k);
    paintBasalLeaves(px, k, leaves, { shape: 'lanceolate', count: 3, seed: 5, ...over });
    return px;
  };

  const withered = (): PixelCanvas => {
    const px = new PixelCanvas(44, 52);
    paintWitheredFlower(px, 2, { leaves: leafTones(FADED_LEAF), stem: barkTones(0x6e5f4d), petals: petalTones(0x886050), form: 'cup', petalCount: 6, size: 9, thickness: 2.5, leaf: 'lanceolate', seed: 5 });
    return px;
  };

  const rows = (px: PixelCanvas): number[] => Array.from({ length: px.height }, (_, y) => y).filter((y) => spanOf(px, { row: y }) > 0);

  it('grows the leaves from the foot: a narrow root on the ground, spreading to both sides higher up', () => {
    const px = tuft();
    const used = rows(px);

    expect(used[used.length - 1]).toBe(px.height - 1);
    expect(spanOf(px, { row: px.height - 1 })).toBeLessThan(px.width * 0.5);
    expect(spanOf(px, { row: Math.round(px.height * 0.5) })).toBeGreaterThan(px.width * 0.5);
    expect(used[0]).toBeGreaterThan(0);
  });

  it('draws a lyrate (radish) leaf on a narrow stalk at the foot, ending broader than a lanceolate one', () => {
    const lyrate = tuft({ shape: 'lyrate' });
    const lanceolate = tuft({ shape: 'lanceolate' });

    const upper = (px: PixelCanvas) => countPixels(px, (_color, _x, y) => y < px.height * 0.55);

    expect(spanOf(lyrate, { row: lyrate.height - 1 })).toBeLessThan(lyrate.width * 0.5);
    expect(upper(lyrate)).toBeGreaterThan(upper(lanceolate));
    expect(countPixels(lyrate, (color) => color === leaves.light)).toBeGreaterThan(0);
  });

  it('draws more leaf with every leaf added', () => {
    const area = [1, 2, 3].map((count) => countPixels(tuft({ count })));

    expect(area[1]).toBeGreaterThan(area[0]);
    expect(area[2]).toBeGreaterThan(area[1]);
  });

  it('splits off the one leaf in front of the stems, from three leaves on', () => {
    expect([1, 2, 3].map(hasFrontLeaf)).toEqual([false, false, true]);
    const front = tuft({ part: 'front' });
    const behind = tuft({ part: 'behind' });

    expect(countPixels(front)).toBeGreaterThan(0);
    expect(countPixels(front)).toBeLessThan(countPixels(behind));
    expect(countPixels(tuft({ count: 2, part: 'front' }))).toBe(0);
    expect(countPixels(tuft())).toBe(countPixels(behind) + countPixels(front, (_c, x, y) => !behind.filled(x, y)));
  });

  it('roots a spread clump over a wide strip, with every second leaf in front and lower', () => {
    const clump = (part?: 'behind' | 'front', spread?: number) => {
      const px = new PixelCanvas(116, 76);
      paintBasalLeaves(px, 2, leaves, { shape: 'lanceolate', count: 9, seed: 5, part, spread });
      return px;
    };
    const ground = (px: PixelCanvas) => spanOf(px, { row: px.height - 1 });

    expect(ground(clump(undefined, 0.6))).toBeGreaterThan(116 * 0.6);
    expect(ground(clump())).toBeLessThan(116 * 0.4);
    expect(ground(clump('front', 0.6))).toBeGreaterThan(116 * 0.3);
    expect(rows(clump('front', 0.6))[0]).toBeGreaterThan(rows(clump('behind', 0.6))[0]);
  });

  it('draws a dead spread clump as several fallen plants side by side', () => {
    const dead = (spread?: number) => {
      const px = new PixelCanvas(90, 52);
      paintWitheredFlower(px, 2, { leaves: leafTones(FADED_LEAF), stem: barkTones(0x6e5f4d), petals: petalTones(0x886050), form: 'cup', petalCount: 6, size: 9, thickness: 2.5, leaf: 'lanceolate', seed: 5, spread });
      return px;
    };

    expect(countPixels(dead(0.6))).toBeGreaterThan(countPixels(dead()) * 1.5);
  });

  it('draws a tulip head taller than wide, about 9 by 11 px when open', () => {
    expect(bloomSize('cup', 'ripe', 9)).toEqual({ width: 9, height: 11 });
    const px = bloom('cup', 'ripe');

    expect(rows(px).length).toBeGreaterThan(Math.max(...rows(px).map((row) => spanOf(px, { row }))));
  });

  it('gives a tulip a dark blotch at its foot, in the centre colour when there is one', () => {
    expect(countPixels(bloom('cup', 'ripe', 2, { center: 0x101010 }), (c) => c === 0x101010)).toBeGreaterThan(0);
  });

  it('draws a closed green bud with petal colour at its tip only, and an open flower without green', () => {
    const bud = bloom('cup', 'unripe');
    const open = bloom('cup', 'ripe');
    const top = (px: PixelCanvas, pick: (c: number) => boolean) => countPixels(px, (c, _x, y) => y < px.height * 0.25 && pick(c));

    expect(countPixels(bud, isGreen)).toBeGreaterThan(countPixels(bud, (c) => c === petals.mid || c === petals.light || c === petals.shadow));
    expect(top(bud, isPetal)).toBeGreaterThan(0);
    expect(top(bud, isGreen)).toBe(0);
    expect(countPixels(open, isGreen)).toBe(0);
    expect(countPixels(open)).toBeGreaterThan(countPixels(bud));
  });

  it('colours a bud further down as it ripens', () => {
    const green = (ripeness: Ripeness) => countPixels(bloom('cup', ripeness), isGreen) / countPixels(bloom('cup', ripeness));

    expect(green('ripening')).toBeGreaterThan(0);
    expect(green('ripening')).toBeLessThan(green('unripe'));
  });

  it('draws every bloom form in the petal tones, each with its own outline', () => {
    const areas = BLOOM_FORMS.map((form) => {
      const px = bloom(form, 'ripe');
      expect(countPixels(px, isPetal)).withContext(form).toBeGreaterThan(countPixels(px) * 0.8);
      return countPixels(px);
    });

    expect(new Set(areas).size).toBe(BLOOM_FORMS.length);
  });

  it('roots the stem at the canvas centre, straight up under an open flower', () => {
    const px = flower(0);
    const mid = px.height / 2;

    expect(px.filled(px.width / 2, mid - 2)).toBeTrue();
    expect(countPixels(px, (_c, _x, y) => y > mid + 4)).toBe(0);
    expect(rows(px)[0]).toBeLessThan(6);
  });

  it('leans to the side of its tilt, the outer flowers on shorter stems, all inside their canvas', () => {
    const side = (px: PixelCanvas) => countPixels(px, (_c, x) => x > px.width / 2) - countPixels(px, (_c, x) => x < px.width / 2);

    expect(side(flower(24))).toBeGreaterThan(0);
    expect(side(flower(-24))).toBeLessThan(0);
    expect(flower(24).height).toBeLessThan(flower(0).height);
    [-24, 0, 24].forEach((lean) => {
      const px = flower(lean);
      expect(countPixels(px, (_c, x, y) => x === 0 || y === 0 || x === px.width - 1)).withContext(`${lean}`).toBe(0);
    });
  });

  it('keeps buds on shorter stems than open flowers', () => {
    expect(flower(0, 'unripe').height).toBeLessThan(flower(0, 'ripening').height);
    expect(flower(0, 'ripening').height).toBeLessThan(flower(0, 'ripe').height);
  });

  it('lays a picked flower on its side with a stub of stem', () => {
    const size = fallenBloomSize('cup', 9);
    const px = new PixelCanvas(size.width * 2, size.height * 2);
    paintFallenBloom(px, 2, 2.5, head('cup', 'ripe'));

    expect(countPixels(px, (c, x) => isPetal(c) && x > px.width / 2)).toBeGreaterThan(0);
    expect(countPixels(px, (c, x) => isGreen(c) && x < px.width / 2)).toBeGreaterThan(0);
  });

  it('draws a dead plant unlike a living one: brown heads hanging below the bend, yellow leaves, nothing green or red', () => {
    const px = withered();
    const dry = petalTones(0x886050);
    const faded = leafTones(FADED_LEAF);
    const headRows = rows(px).filter((y) => Array.from({ length: px.width }, (_, x) => px.get(x, y)).some((c) => c === dry.mid || c === dry.light));

    expect(countPixels(px, (c) => isGreen(c) || isPetal(c) || c === leaves.mid)).toBe(0);
    expect(countPixels(px, (c) => c === faded.mid)).toBeGreaterThan(0);
    expect(headRows[0]).toBeGreaterThan(rows(px)[0]);
  });

  it('keeps its shape on a coarse grid (pixelDetail 1)', () => {
    const px = bloom('cup', 'ripe', 1);

    expect(rows(px).length).toBeGreaterThan(8);
    expect(countPixels(px, (c) => c === petals.mid || c === petals.light)).toBeGreaterThan(countPixels(px) * 0.4);
    expect(countPixels(flower(0, 'ripe', 1), isGreen)).toBeGreaterThan(0);
    expect(countPixels(tuft({}, 1))).toBeGreaterThan(0);
  });

  it('paints opaque pixels only, in at most four tones per material', () => {
    const g = new Graphics();
    flower(12).paint(g, 0.5);
    const fills = g.context.instructions.map((i) => (i.data as { style: { alpha: number } }).style.alpha);
    const tones = new Set<number>();
    const px = flower(12);
    countPixels(px, (c) => !!tones.add(c));

    expect(fills.length).toBeGreaterThan(0);
    expect(fills.every((alpha) => alpha === 1)).toBeTrue();
    expect(tones.size).toBeLessThanOrEqual(8);
    g.destroy();
  });
});
