import { lerpColor } from '@core/graphics/color.func';
import { gourdExtent, gourdSize, paintGourd } from '@render/assets/plant/gourd-painter';
import { PixelCanvas } from '@render/assets/pixel-canvas';

describe('gourd painter', () => {
  const COLOR = 0xa9cf86;
  const SIZE = 12;
  const STALK = 3;

  const gourd = (k = 2, tilt = 0) => {
    const { width, height } = gourdExtent(SIZE, STALK, tilt);
    const px = new PixelCanvas(width * k, height * k);
    paintGourd(px, k, COLOR, SIZE, STALK, tilt);
    return px;
  };
  const rowWidths = (px: PixelCanvas): number[] =>
    Array.from({ length: px.height }, (_, y) => Array.from({ length: px.width }, (_, x) => px.filled(x, y)).filter(Boolean).length);
  /** Widest row of each bulb and the narrowest row between them. */
  const profile = (px: PixelCanvas) => {
    const widths = rowWidths(px);
    const middle = Math.round(px.height * 0.55);
    const upper = Math.max(...widths.slice(0, middle));
    const lower = Math.max(...widths.slice(middle));
    return { upper, lower, waist: Math.min(...widths.slice(widths.indexOf(upper), widths.lastIndexOf(lower))) };
  };

  [1, 2].forEach((k) =>
    it(`narrows to a waist at least 25% slimmer than both bulbs, at pixelDetail ${k}`, () => {
      const { upper, lower, waist } = profile(gourd(k));

      expect(waist).toBeLessThanOrEqual(upper * 0.75);
      expect(waist).toBeLessThanOrEqual(lower * 0.75);
      expect(upper).toBeLessThan(lower);
    }),
  );

  it('is taller than wide, on a stalk of the given length', () => {
    const { width, height } = gourdSize(SIZE, STALK);

    expect(height).toBeGreaterThan(width * 1.5);
    expect(height - gourdSize(SIZE, 0).height).toBe(STALK);
    const widths = rowWidths(gourd());
    widths.slice(0, STALK * 2).forEach((w) => expect(w).toBe(2));
  });

  it('carries a pale bloom on its lit left side only', () => {
    const px = gourd();
    const bloom = lerpColor(COLOR, 0xffffff, 0.75);
    const columns: number[] = [];
    for (let y = 0; y < px.height; y++) for (let x = 0; x < px.width; x++) if (px.get(x, y) === bloom) columns.push(x);

    expect(columns.length).toBeGreaterThan(4);
    expect(Math.max(...columns)).toBeLessThan(px.width / 2);
  });

  it('keeps the whole gourd inside its texture when it leans, and lies wider than tall when fallen', () => {
    const area = (px: PixelCanvas) => rowWidths(px).reduce((sum, w) => sum + w, 0);
    const upright = area(gourd());

    [3, -4, 6, -6, 90].forEach((tilt) => expect(Math.abs(area(gourd(2, tilt)) - upright) / upright).withContext(`${tilt}`).toBeLessThan(0.06));
    const lying = gourdExtent(SIZE, STALK, 90);
    expect(lying.width).toBeGreaterThan(lying.height);
  });
});
