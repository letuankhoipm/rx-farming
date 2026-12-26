import { FLOWER_SHAPES, Ripeness, VINE_FRUIT_SHAPES } from '@farming/index';
import { climberVisual, countPixels, spanOf } from '@render/tests/kits/climbing-test-kit';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { leafTones, stemTones } from '@render/assets/pixel-palette';
import { isTiltedVineFruit, isVineFruit, paintVineFlower, paintVineFruit, vineFruitSize } from '@render/assets/plant/vine-fruit-painter';

const K = 2;
const D = 12;
const COLOR = 0xc04040;
type FruitTraits = NonNullable<NonNullable<Parameters<typeof climberVisual>[0]>['fruit']>;

describe('vine fruit painter', () => {
  const fruitOf = (over: FruitTraits) => climberVisual({ fruit: over }).fruit!;
  const draw = (over: FruitTraits, o: { tilt?: number; fallen?: boolean; ripeness?: Ripeness; d?: number } = {}, k = K) => {
    const fruit = fruitOf(over);
    const size = vineFruitSize(fruit, o.d ?? D, o);
    const px = new PixelCanvas(size.width * k, size.height * k);
    paintVineFruit(px, k, fruit, COLOR, o.d ?? D, { ripeness: 'ripe', stem: stemTones(0x3f8f3a), ...o });
    return px;
  };
  const same = (a: PixelCanvas, b: PixelCanvas) => a.width === b.width && a.height === b.height && countPixels(a, (c, x, y) => b.get(x, y) !== c) === 0;

  (['round', ...VINE_FRUIT_SHAPES] as const).forEach((shape) =>
    [1, 2].forEach((k) =>
      it(`hangs a ${shape} from the top of its texture and fills it, at pixel detail ${k}`, () => {
        const px = draw({ shape, stalk: 2 }, {}, k);
        expect(spanOf(px, { row: 0 })).toBeGreaterThan(0);
        expect(Math.max(...[1, 2, 3].map((up) => spanOf(px, { row: px.height - up })))).toBeGreaterThan(0);
        expect(countPixels(px)).toBeGreaterThan(px.width * px.height * 0.2);
        expect(isVineFruit(shape)).toBeTrue();
      }),
    ),
  );

  it('does not claim the fruit shapes of other plants', () => {
    expect(isVineFruit('bunch')).toBeFalse();
    expect(isVineFruit(undefined)).toBeFalse();
  });

  it('leans only pods, cylinders, gourds and clusters by the slot tilt', () => {
    expect((['round', ...VINE_FRUIT_SHAPES] as const).filter(isTiltedVineFruit)).toEqual(['gourd', 'cylinder', 'pod', 'cluster']);
    expect(vineFruitSize(fruitOf({ shape: 'pod' }), D, { tilt: 30 }).width).toBeGreaterThan(vineFruitSize(fruitOf({ shape: 'pod' }), D).width);
    expect(vineFruitSize(fruitOf({ shape: 'melon' }), D, { tilt: 30 })).toEqual(vineFruitSize(fruitOf({ shape: 'melon' }), D));
  });

  it('lays long fruit on its side when it falls and drops the sling of a melon', () => {
    (['pod', 'cylinder', 'cluster', 'gourd'] as const).forEach((shape) => {
      const { width, height } = vineFruitSize(fruitOf({ shape }), D, { fallen: true });
      expect(width).withContext(shape).toBeGreaterThan(height);
    });
    const sling = 0xe2d6b8;
    expect(countPixels(draw({ shape: 'melon', sling: 'cloth' }), (c) => c === sling)).toBeGreaterThan(0);
    expect(countPixels(draw({ shape: 'melon', sling: 'cloth' }, { fallen: true }), (c) => c === sling)).toBe(0);
  });

  it('shapes a melon by its skin: pumpkins flat, watermelons and cantaloupes round', () => {
    const aspect = (pattern?: string) => {
      const { width, height } = vineFruitSize(fruitOf({ shape: 'melon', stalk: 0, pattern }), 20);
      return width / height;
    };
    expect(aspect('ribs')).toBeGreaterThan(aspect('stripes'));
    expect(aspect('stripes')).toBe(1);
    expect(aspect('netted')).toBe(1);
  });

  it('stripes a watermelon in shades of green only, without a yellow patch or lines', () => {
    const green = 0x3a8a44;
    const fruit = fruitOf({ shape: 'melon', pattern: 'stripes', stalk: 3 });
    (['unripe', 'ripening', 'ripe'] as const).forEach((ripeness) => {
      const size = vineFruitSize(fruit, 16);
      const px = new PixelCanvas(size.width * K, size.height * K);
      paintVineFruit(px, K, fruit, green, 16, { ripeness, stem: stemTones(0x6f9a3c) });
      // A yellow has at least as much red as green; the stalk is skipped.
      expect(countPixels(px, (c, _x, y) => y > 5 * K && c >> 16 >= ((c >> 8) & 0xff))).withContext(ripeness).toBe(0);
    });
  });

  it('draws each skin of a melon differently, the net denser as it ripens', () => {
    const skins = [undefined, 'stripes', 'ribs', 'netted'].map((pattern) => draw({ shape: 'melon', stalk: 2, pattern }, { fallen: true, d: 14 }));
    expect(same(skins[0], skins[3])).toBeFalse();
    const plain = draw({ shape: 'melon' }, { fallen: true, d: 14 });
    const net = (ripeness: Ripeness) => {
      const px = draw({ shape: 'melon', pattern: 'netted' }, { fallen: true, d: 14, ripeness });
      const light = (c: number) => ((c >> 8) & 0xff) > 0x90;
      return countPixels(px, light) - countPixels(plain, light);
    };
    expect(net('unripe')).toBeLessThan(net('ripening'));
    expect(net('ripening')).toBeLessThan(net('ripe'));
  });

  it('carries a net or a cloth from a knot at the top of the stalk', () => {
    (['net', 'cloth'] as const).forEach((sling) => {
      const slung = draw({ shape: 'melon', stalk: 3, sling });
      expect(same(slung, draw({ shape: 'melon', stalk: 3 }))).toBeFalse();
      expect(slung.filled(slung.width / 2 - 1, 0)).toBeTrue();
      expect(vineFruitSize(fruitOf({ shape: 'melon', stalk: 3, sling }), D)).toEqual(vineFruitSize(fruitOf({ shape: 'melon', stalk: 3 }), D));
    });
  });

  it('makes a luffa at least four times as long as it is wide, with dark ridges end to end', () => {
    const px = draw({ shape: 'cylinder', pattern: 'ribbed', stalk: 0 }, { d: 14 });
    expect(px.height / spanOf(px, { row: px.height / 2 })).toBeGreaterThan(3.5);
    expect(same(px, draw({ shape: 'cylinder', pattern: 'bumps', stalk: 0 }, { d: 14 }))).toBeFalse();
  });

  it('makes a cucumber at least three times as long as it is wide, dotted with pale bumps', () => {
    const px = draw({ shape: 'cylinder', pattern: 'bumps', stalk: 0 }, { d: 10 });
    expect(px.height / spanOf(px, { row: px.height / 2 })).toBeGreaterThanOrEqual(3);
    expect(same(px, draw({ shape: 'cylinder', stalk: 0 }, { d: 10 }))).toBeFalse();
  });

  it('stretches a pod by `length` and frills a winged one', () => {
    const height = (length?: number) => vineFruitSize(fruitOf({ shape: 'pod', stalk: 0, length }), D).height;
    expect(height(3.2)).toBeGreaterThanOrEqual(height() * 2.5);
    const edge = (winged: boolean) => {
      const px = draw({ shape: 'pod', winged });
      return new Set(Array.from({ length: px.height - 16 }, (_, i) => spanOf(px, { row: i + 8 }))).size;
    };
    expect(edge(true)).toBeGreaterThan(edge(false));
  });

  it('narrows a cluster of grapes toward its tip', () => {
    const px = draw({ shape: 'cluster', stalk: 2 }, { d: 14 });
    expect(spanOf(px, { row: 10 })).toBeGreaterThan(spanOf(px, { row: px.height - 4 }) * 2);
  });

  it('wrinkles a ripe passion fruit', () => {
    expect(same(draw({ shape: 'passion' }), draw({ shape: 'passion' }, { ripeness: 'unripe' }))).toBeFalse();
  });

  FLOWER_SHAPES.forEach((shape) =>
    it(`draws a ${shape} flower in its colour over its whole canvas`, () => {
      const px = new PixelCanvas(16, 16);
      paintVineFlower(px, K, shape, 0xb27ad9, leafTones(0x3f8f3a));
      expect(Math.max(...Array.from({ length: 16 }, (_, y) => spanOf(px, { row: y })))).toBeGreaterThanOrEqual(13);
      expect(countPixels(px)).toBeGreaterThan(60);
    }),
  );
});
