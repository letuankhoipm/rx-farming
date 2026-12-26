import { countPixels, spanOf } from '@render/tests/kits/climbing-test-kit';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { leafTones } from '@render/assets/pixel-palette';
import { leafBlades, LeafLook, leafRadius, leafRoot, paintVineLeaf } from '@render/assets/plant/vine-leaf-painter';

const DOWN = Math.PI / 2;
const TONES = leafTones(0x3f8f3a);

describe('vine leaf painter', () => {
  const draw = (over: Partial<LeafLook> = {}, k = 2) => {
    const size = 14 * k;
    const px = new PixelCanvas(size * 2, size * 2);
    paintVineLeaf(px, k, TONES, { shape: 'heart', x: size, y: size, size, angle: DOWN, lobes: 1, serrated: false, veins: true, ...over });
    return px;
  };
  /** Separate runs of filled pixels in a row: the lobes it crosses. */
  const runs = (px: PixelCanvas, row: number) => Array.from({ length: px.width }, (_, x) => px.filled(x, row) && !px.filled(x - 1, row)).filter(Boolean).length;
  const shapes = ['heart', 'lobed', 'palmate', 'pinnate', 'trifoliate'] as const;

  shapes.forEach((shape) =>
    [1, 2].forEach((k) =>
      it(`draws a ${shape} leaf about as long as asked at pixel detail ${k}`, () => {
        const lobes = shape === 'heart' ? 1 : shape === 'trifoliate' ? 3 : 5;
        const px = draw({ shape, lobes, serrated: true }, k);
        const rows = Array.from({ length: px.height }, (_, y) => spanOf(px, { row: y }) > 0).filter(Boolean).length;
        expect(rows).toBeGreaterThan(14 * k * 0.7);
        expect(rows).toBeLessThan(14 * k * 1.25);
      }),
    ),
  );

  it('points a heart leaf at its tip and rounds it at the base', () => {
    const px = draw();
    const rows = Array.from({ length: px.height }, (_, y) => spanOf(px, { row: y })).filter((width) => width > 0);
    expect(rows[rows.length - 2]).toBeLessThan(5);
    expect(Math.max(...rows.slice(0, rows.length / 2))).toBeGreaterThan(Math.max(...rows.slice(-4)) * 2);
  });

  it('cuts a palmate leaf deeper than a heart leaf, deepest with three lobes, and hardly at all when its edge is smooth', () => {
    const dip = (shape: 'heart' | 'palmate', lobes: number, deep = true) => Math.min(...Array.from({ length: 60 }, (_, i) => leafRadius(shape, lobes, (i / 60) * 1.3, deep)));
    expect(dip('palmate', 5)).toBeLessThan(dip('heart', 5));
    expect(dip('palmate', 3)).toBeLessThan(dip('palmate', 5));
    expect(dip('palmate', 5, false)).toBeGreaterThan(dip('palmate', 5));
  });

  it('has as many corners as lobes', () => {
    const corners = (lobes: number) => {
      const r = Array.from({ length: 721 }, (_, i) => leafRadius('palmate', lobes, (i / 720 - 0.5) * 4.2));
      return r.filter((value, i) => i > 0 && i < r.length - 1 && value > r[i - 1] && value >= r[i + 1]).length;
    };
    expect(corners(3)).toBe(3);
    expect(corners(5)).toBe(5);
  });

  it('builds compound leaves from leaflets: three for a bean, `lobes` for a tomato, the end one largest', () => {
    expect(leafBlades('trifoliate', 3).length).toBe(3);
    expect(leafBlades('pinnate', 5).length).toBe(5);
    expect(leafBlades('lobed', 7).length).toBe(7);
    ([['trifoliate', 3], ['pinnate', 5], ['lobed', 5]] as const).forEach(([shape, lobes]) => {
      const blades = leafBlades(shape, lobes);
      const end = blades[blades.length - 1];
      expect(end.angle).toBe(0);
      blades.slice(0, -1).forEach((blade) => expect(blade.length).toBeLessThan(end.length));
    });
  });

  it('separates the lobes of a lobed leaf', () => {
    const px = draw({ shape: 'lobed', lobes: 5 });
    expect(Math.max(...Array.from({ length: px.height }, (_, y) => runs(px, y)))).toBeGreaterThanOrEqual(3);
  });

  it('darkens a leaf at the back and shrivels a dead one', () => {
    const light = (px: PixelCanvas) => countPixels(px, (c) => c === TONES.light || c === TONES.spec);
    expect(light(draw())).toBeGreaterThan(0);
    expect(light(draw({ back: true }))).toBe(0);
    shapes.forEach((shape) => expect(countPixels(draw({ shape, lobes: 5, curled: true }))).toBeLessThan(countPixels(draw({ shape, lobes: 5 }))));
  });

  it('draws veins only when asked for, and drops side veins and teeth at low pixel detail', () => {
    const spec = (px: PixelCanvas) => countPixels(px, (c) => c === TONES.spec);
    expect(spec(draw({ veins: true }))).toBeGreaterThan(spec(draw({ veins: false })));
    expect(countPixels(draw({ serrated: true, shape: 'palmate', lobes: 5 }, 2))).not.toBe(countPixels(draw({ serrated: false, shape: 'palmate', lobes: 5 }, 2)));
    expect(countPixels(draw({ serrated: true }, 1))).toBe(countPixels(draw({ serrated: false }, 1)));
  });

  it('puts the stalk at the base of the leaf, opposite its tip', () => {
    const at = { x: 20, y: 20, size: 20, angle: DOWN };
    expect(leafRoot({ ...at, shape: 'heart' }).y).toBeCloseTo(16);
    expect(leafRoot({ ...at, shape: 'trifoliate' }).y).toBeCloseTo(10);
  });
});
