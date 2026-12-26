import { barkTones, leafTones, PIXEL_OUTLINE } from '@render/assets/pixel-palette';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { paintUmbrellaCrown } from '@render/assets/tree/umbrella-painter';

function rowSpan(px: PixelCanvas, y: number): number {
  let left = -1;
  let right = -1;
  for (let x = 0; x < px.width; x++) {
    if (!px.filled(x, y)) continue;
    if (left < 0) left = x;
    right = x;
  }
  return left < 0 ? 0 : right - left + 1;
}

function firstFilledRow(px: PixelCanvas): number {
  for (let y = 0; y < px.height; y++) if (rowSpan(px, y) > 0) return y;
  return px.height;
}

describe('umbrella painter (dragon tree)', () => {
  const k = 2;
  const leaves = leafTones(0x5a8f6c);
  const bark = barkTones(0x9a8f7a);
  const crown = (rosettes = 7, seed = 5) => {
    const px = new PixelCanvas(230, 166);
    paintUmbrellaCrown(px, k, leaves, bark, { rosettes, trunk: 30, seed });
    return px;
  };

  it('spreads a wide dome of leaves over a narrow trunk', () => {
    const px = crown();
    const widest = Math.max(...Array.from({ length: px.height }, (_, y) => rowSpan(px, y)));
    expect(widest).toBeGreaterThan(px.width * 0.85);
    expect(rowSpan(px, px.height - 1)).toBeLessThan(px.width * 0.25);
  });

  it('is a flat-topped dome: the top is near the texture top and the leaves stay in the upper part', () => {
    const px = crown();
    expect(firstFilledRow(px)).toBeLessThan(px.height * 0.1);
    let leafy = 0;
    let leafyLow = 0;
    for (let y = 0; y < px.height; y++) {
      for (let x = 0; x < px.width; x++) {
        const c = px.get(x, y);
        if (c === leaves.mid || c === leaves.light) {
          leafy++;
          if (y > px.height * 0.7) leafyLow++;
        }
      }
    }
    expect(leafy).toBeGreaterThan(0);
    expect(leafyLow).toBe(0);
  });

  it('shows bark limbs under the crown and outlines the whole shape', () => {
    const px = crown();
    let barkPx = 0;
    let outline = 0;
    for (let y = 0; y < px.height; y++) {
      for (let x = 0; x < px.width; x++) {
        const c = px.get(x, y);
        if (c === bark.mid || c === bark.light || c === bark.shadow) barkPx++;
        if (c === PIXEL_OUTLINE) outline++;
      }
    }
    expect(barkPx).toBeGreaterThan(50);
    expect(outline).toBeGreaterThan(100);
  });

  it('draws a smaller crown with fewer rosettes, and the same crown for the same seed', () => {
    const filled = (px: PixelCanvas) => Array.from({ length: px.height }, (_, y) => rowSpan(px, y)).reduce((a, b) => a + b, 0);
    expect(filled(crown(4))).toBeLessThan(filled(crown(7)));
    expect(filled(crown(7, 9))).toBe(filled(crown(7, 9)));
  });
});
