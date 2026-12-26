import { leafTones, PIXEL_OUTLINE } from '@render/assets/pixel-palette';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { columnHalfWidth, paintColumnCrown } from '@render/assets/tree/column-painter';

function rowSpan(px: PixelCanvas, y: number): number {
  let n = 0;
  for (let x = 0; x < px.width; x++) if (px.filled(x, y)) n++;
  return n;
}

describe('column painter (Italian cypress)', () => {
  const k = 2;
  const leaves = leafTones(0x2f5e36);
  const crown = (seed = 4) => {
    const px = new PixelCanvas(80, 254);
    paintColumnCrown(px, k, leaves, { seed });
    return px;
  };

  it('is pointed at the top, widest below the middle and a little narrower at the foot', () => {
    expect(columnHalfWidth(0.02)).toBeLessThan(0.15);
    expect(columnHalfWidth(0.58)).toBeCloseTo(1, 5);
    expect(columnHalfWidth(0.98)).toBeLessThan(columnHalfWidth(0.58));
    expect(columnHalfWidth(0.98)).toBeGreaterThan(0.7);
    expect(columnHalfWidth(0)).toBe(0);
    expect(columnHalfWidth(1.2)).toBe(0);
  });

  it('paints a tall narrow flame: thin near the top, wide in the body, bare at the very foot for the trunk', () => {
    const px = crown();
    expect(rowSpan(px, Math.round(px.height * 0.03))).toBeLessThan(px.width * 0.3);
    expect(rowSpan(px, Math.round(px.height * 0.55))).toBeGreaterThan(px.width * 0.75);
    expect(rowSpan(px, px.height - 1)).toBe(0);
  });

  it('is lit from the left: its left half holds more light tones than its right half', () => {
    const px = crown();
    let left = 0;
    let right = 0;
    for (let y = 0; y < px.height; y++) {
      for (let x = 0; x < px.width; x++) {
        const c = px.get(x, y);
        if (c !== leaves.light && c !== leaves.spec) continue;
        if (x < px.width / 2) left++;
        else right++;
      }
    }
    expect(left).toBeGreaterThan(right * 2);
  });

  it('outlines the silhouette and repeats for the same seed', () => {
    const px = crown(9);
    let outline = 0;
    for (let y = 0; y < px.height; y++) for (let x = 0; x < px.width; x++) if (px.get(x, y) === PIXEL_OUTLINE) outline++;
    expect(outline).toBeGreaterThan(px.height);
    const again = crown(9);
    for (let y = 0; y < px.height; y += 7) for (let x = 0; x < px.width; x += 3) expect(again.get(x, y)).toBe(px.get(x, y));
  });
});
