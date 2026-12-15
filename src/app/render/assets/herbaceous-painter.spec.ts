import { lerpColor } from '../util/color.func';
import { barkTones, leafTones, PIXEL_OUTLINE, stemTones } from './pixel-palette';
import { PixelCanvas } from './pixel-canvas';
import { bunchExtent, paintBlades, paintBunch, paintCanes, paintCoconut, paintFallenBunch, paintFronds, paintPanicle, paintPseudostem, panicleExtent } from './herbaceous-painter';

function count(px: PixelCanvas, test: (color: number, x: number, y: number) => boolean = () => true): number {
  let n = 0;
  for (let y = 0; y < px.height; y++) for (let x = 0; x < px.width; x++) if (px.filled(x, y) && test(px.get(x, y), x, y)) n++;
  return n;
}

function rowWidth(px: PixelCanvas, y: number): number {
  let n = 0;
  for (let x = 0; x < px.width; x++) if (px.filled(x, y)) n++;
  return n;
}

describe('herbaceous painter', () => {
  const k = 2;
  const bark = barkTones(0x8a5a30);
  const leaves = leafTones(0x3e9a3a);

  describe('paintPseudostem', () => {
    const stem = () => {
      const px = new PixelCanvas(40, 120);
      paintPseudostem(px, k, bark, { cx: 20, top: 0, bottom: 119, body: 24, seed: 7 });
      return px;
    };

    it('tapers toward the top and flares at the foot', () => {
      const px = stem();

      expect(rowWidth(px, 0)).toBeLessThan(rowWidth(px, 60));
      expect(rowWidth(px, 60)).toBeLessThan(rowWidth(px, 119));
    });

    it('creases each leaf sheath, so the stem reads as stacked segments', () => {
      const creases = count(stem(), (color) => color === bark.crevice);

      expect(creases).toBeGreaterThan(40);
    });
  });

  describe('stemTones', () => {
    const channels = (c: number) => ({ r: (c >> 16) & 255, g: (c >> 8) & 255, b: c & 255 });

    it('keeps a green trunk.color green in every tone, so a green pseudo-stem needs only the data colour', () => {
      const tones = stemTones(0x6e9e3a);

      [tones.pale, tones.light, tones.mid, tones.shadow].forEach((tone) => {
        const { r, g, b } = channels(tone);
        expect(g).toBeGreaterThan(r);
        expect(g).toBeGreaterThan(b);
      });
    });

    it('steps from pale to crevice by brightness', () => {
      const tones = stemTones(0x6e9e3a);
      const luma = (c: number) => channels(c).r + channels(c).g + channels(c).b;

      expect(luma(tones.pale)).toBeGreaterThan(luma(tones.light));
      expect(luma(tones.light)).toBeGreaterThan(luma(tones.mid));
      expect(luma(tones.mid)).toBeGreaterThan(luma(tones.shadow));
      expect(luma(tones.shadow)).toBeGreaterThan(luma(tones.crevice));
    });
  });

  describe('paintFronds', () => {
    const crown = (fronds: number, droop = 0.7) => {
      const px = new PixelCanvas(160, 120);
      paintFronds(px, k, leaves, { origin: { x: 80, y: 90 }, count: fronds, droop, seed: 3 });
      return px;
    };

    it('covers more of the crown with more fronds', () => {
      expect(count(crown(3))).toBeLessThan(count(crown(9)));
    });

    it('spreads the fan to both sides and lets the outer tips hang below the stem top', () => {
      const px = crown(9);

      expect(count(px, (_, x) => x < 40)).toBeGreaterThan(0);
      expect(count(px, (_, x) => x > 120)).toBeGreaterThan(0);
      expect(count(px, (_, _x, y) => y > 95)).toBeGreaterThan(0);
      expect(count(crown(9, 0), (_, _x, y) => y > 95)).toBeLessThan(count(px, (_, _x, y) => y > 95));
    });

    it('splits a feather frond into separate leaflets, where a torn blade stays in one piece', () => {
      // The contour runs round every leaflet, so it takes up far more of the frond than the rim of a single blade.
      const contourShare = (leaflets: boolean) => {
        const px = new PixelCanvas(160, 120);
        paintFronds(px, k, leaves, { origin: { x: 80, y: 115 }, count: 1, droop: 0, seed: 3, leaflets });
        const contour = lerpColor(leaves.deep, PIXEL_OUTLINE, 0.55);
        return count(px, (color) => color === contour) / count(px);
      };

      expect(contourShare(true)).toBeGreaterThan(contourShare(false) * 1.5);
    });

    it('lights the midribs of the front fronds', () => {
      expect(count(crown(9), (color) => color === leaves.spec)).toBeGreaterThan(0);
    });

    const shaped = (blade?: number, torn?: boolean) => {
      const px = new PixelCanvas(160, 120);
      paintFronds(px, k, leaves, { origin: { x: 80, y: 90 }, count: 9, droop: 0.7, seed: 3, blade, torn });
      return count(px);
    };

    it('draws narrower blades with a smaller blade factor (sugarcane-like leaves)', () => {
      expect(shaped(0.35)).toBeLessThan(shaped(1) * 0.7);
      expect(shaped(1)).toBe(shaped());
    });

    it('draws whole, untorn blades when torn is false: no notches, so the contour is a smaller share of the leaf', () => {
      const contourShare = (torn: boolean) => {
        const px = new PixelCanvas(160, 120);
        paintFronds(px, k, leaves, { origin: { x: 80, y: 115 }, count: 1, droop: 0, seed: 3, torn });
        const rim = lerpColor(leaves.deep, PIXEL_OUTLINE, 0.55);
        return count(px, (c) => c === rim) / count(px);
      };
      expect(contourShare(false)).toBeLessThan(contourShare(true));
    });
  });

  describe('paintCanes', () => {
    const stem = stemTones(0x6a2f4f);
    const clump = () => {
      const px = new PixelCanvas(60, 120);
      paintCanes(px, k, stem, { cx: 30, top: 0, bottom: 119, body: 48, seed: 5 });
      return px;
    };

    it('draws a clump of several canes that fan out toward the top', () => {
      const px = clump();
      // Each cane has its own contour, so a row across the clump crosses a dark edge between every two canes.
      expect(count(px, (c, _x, y) => y === 60 && c === PIXEL_OUTLINE)).toBeGreaterThanOrEqual(6);
      const span = (y: number) => {
        const xs = Array.from({ length: px.width }, (_, x) => x).filter((x) => px.filled(x, y));
        return xs[xs.length - 1] - xs[0];
      };
      expect(span(50)).toBeGreaterThan(span(118));
    });

    it('rings every cane at its nodes and lights a waxy band below each node', () => {
      const px = clump();
      expect(count(px, (c) => c === stem.crevice)).toBeGreaterThan(20);
      expect(count(px, (c) => c === stem.pale)).toBeGreaterThan(20);
      expect(count(px, (c) => c === stem.light)).toBeGreaterThan(0);
    });

    it('keeps the outer canes shorter than the middle one', () => {
      const px = clump();
      const topOf = (x0: number, x1: number) => {
        for (let y = 0; y < px.height; y++) for (let x = x0; x < x1; x++) if (px.filled(x, y)) return y;
        return px.height;
      };
      expect(topOf(26, 34)).toBeLessThan(topOf(0, 12));
      expect(topOf(26, 34)).toBeLessThan(topOf(48, 60));
    });
  });

  describe('paintBlades', () => {
    const tuft = (droop: number, blades = 13) => {
      const px = new PixelCanvas(128, 130);
      paintBlades(px, k, leaves, { origin: { x: 64, y: 129 }, count: blades, droop, seed: 5 });
      return px;
    };
    const edgeTop = (px: PixelCanvas) => {
      for (let y = 0; y < px.height; y++) for (let x = 0; x < 10; x++) if (px.filled(x, y)) return y;
      return px.height;
    };

    it('rises from a narrow foot to the top and spreads to both sides', () => {
      const px = tuft(0.75);

      expect(rowWidth(px, 128)).toBeGreaterThan(0);
      expect(rowWidth(px, 128)).toBeLessThan(64);
      expect(count(px, (_c, _x, y) => y < 20)).toBeGreaterThan(0);
      expect(count(px, (_c, x) => x < 10)).toBeGreaterThan(0);
      expect(count(px, (_c, x) => x >= 118)).toBeGreaterThan(0);
    });

    it('drops the tips of the outer blades with droop', () => {
      expect(edgeTop(tuft(1))).toBeGreaterThan(edgeTop(tuft(0)));
    });

    it('draws a single upright blade when asked for one', () => {
      const px = tuft(0.5, 1);

      expect(count(px)).toBeGreaterThan(0);
      expect(count(px, (_c, x) => x < 40 || x > 88)).toBe(0);
    });
  });

  describe('paintPanicle', () => {
    const ripe = 0xe0a43a;
    const ear = (tilt: number, bend = 0.28) => {
      const size = panicleExtent(26, 64, { tilt, bend });
      const px = new PixelCanvas(size.width, size.height);
      paintPanicle(px, k, ripe, { tilt, bend }, { width: 26, height: 64 });
      return px;
    };
    const grainX = (px: PixelCanvas) => {
      let sum = 0;
      const n = count(px, (c, x) => c === ripe && (sum += x) >= 0);
      return sum / n - px.width / 2;
    };

    it('hangs kernels in the fruit colour below a bare stalk', () => {
      const px = new PixelCanvas(26, 64);
      paintPanicle(px, k, ripe);

      expect(count(px, (c) => c === ripe)).toBeGreaterThan(100);
      expect(count(px, (_c, _x, y) => y < 6)).toBeGreaterThan(0);
      expect(count(px, (c, _x, y) => y < 6 && c === ripe)).toBe(0);
    });

    it('bows like an inverted parabola: up from the stem, then down past its start', () => {
      const size = panicleExtent(26, 120, { tilt: 70, bend: 0.45 });
      const px = new PixelCanvas(size.width, size.height);
      paintPanicle(px, k, ripe, { tilt: 70, bend: 0.45 }, { width: 26, height: 120 }, 11);
      const box = { top: px.height, bottom: 0, stem: 0, stemY: 0 };
      for (let y = 0; y < px.height; y++) {
        for (let x = 0; x < px.width; x++) {
          if (!px.filled(x, y)) continue;
          box.top = Math.min(box.top, y);
          box.bottom = y;
          if (x > box.stem) [box.stem, box.stemY] = [x, y];
        }
      }

      // The stalk end (rightmost on a left ear) sits below the top of the arch and above the hanging tip.
      expect(box.stemY).toBeGreaterThan(box.top + 10);
      expect(box.bottom).toBeGreaterThan(box.stemY + 10);
      expect(box.top).toBeGreaterThan(0);
      expect(box.bottom).toBeLessThan(px.height - 1);
    });

    it('bows a steep ear less, so its tip hangs down instead of curling back under the plant', () => {
      const tipX = (bend: number) => {
        const size = panicleExtent(26, 120, { tilt: 19, bend });
        const px = new PixelCanvas(size.width, size.height);
        paintPanicle(px, k, ripe, { tilt: 19, bend }, { width: 26, height: 120 }, 11);
        for (let y = px.height - 1; y >= 0; y--) for (let x = 0; x < px.width; x++) if (px.filled(x, y)) return x - px.width / 2;
        return 0;
      };

      expect(tipX(0.5)).toBeLessThan(0);
      expect(tipX(0.5)).toBe(tipX(0.3));
    });

    it('reaches away from the stem: a clockwise lean points the grain left, the mirrored one right', () => {
      expect(grainX(ear(80))).toBeLessThan(0);
      expect(grainX(ear(-80))).toBeGreaterThan(0);
    });
  });

  describe('paintCoconut', () => {
    const paint = (color: number) => {
      const px = new PixelCanvas(28, 24);
      paintCoconut(px, 2, color);
      return px;
    };
    const tones = (px: PixelCanvas) => {
      const found = new Set<number>();
      for (let y = 0; y < px.height; y++) for (let x = 0; x < px.width; x++) if (px.filled(x, y)) found.add(px.get(x, y));
      return found;
    };

    it('fills an oval nut with clear corners, the husk colour and several fibre tones', () => {
      const px = paint(0x8a4e26);

      expect(px.filled(0, 0)).toBeFalse();
      expect(px.filled(14, 12)).toBeTrue();
      expect(tones(px).has(0x8a4e26)).toBeTrue();
      expect(tones(px).size).toBeGreaterThanOrEqual(5);
    });

    it('derives every tone from the ripeness colour and draws the same nut each time', () => {
      expect([...tones(paint(0x7fae3e))].some((c) => tones(paint(0x8a4e26)).has(c))).toBeFalse();
      expect([...tones(paint(0x8a4e26))]).toEqual([...tones(paint(0x8a4e26))]);
    });
  });

  describe('bunches', () => {
    const channels = (c: number) => ({ r: (c >> 16) & 255, g: (c >> 8) & 255, b: c & 255 });

    it('fills a hanging bunch with hands of fingers in the fruit colour', () => {
      const px = new PixelCanvas(46, 72);
      paintBunch(px, k, 0xffe135);

      expect(count(px, (color) => color === 0xffe135)).toBeGreaterThan(150);
    });

    it('hangs the purple banana heart at the very bottom, on the green stalk below the hands', () => {
      const px = new PixelCanvas(40, 76);
      paintBunch(px, k, 0xffe135);
      const purple = (c: number) => channels(c).r > channels(c).g + 30 && channels(c).b > channels(c).g;
      const green = (c: number) => channels(c).g > channels(c).r && channels(c).g > channels(c).b;
      const heartTop = Math.round(76 * 0.7);

      expect(count(px, (c, _x, y) => y >= heartTop && purple(c))).toBeGreaterThan(40);
      expect(count(px, (c, _x, y) => y < heartTop - 2 && purple(c))).toBe(0);
      expect(count(px, (c, _x, y) => y >= heartTop && c === 0xffe135)).toBe(0);
      expect(count(px, (c, _x, y) => y > 76 * 0.6 && y < heartTop && green(c))).toBeGreaterThan(0);
      expect(count(px, (_c, _x, y) => y >= 72)).toBeGreaterThan(0);
    });

    const posed = (tilt: number, bend: number) => {
      const size = bunchExtent(40, 76, { tilt, bend });
      const px = new PixelCanvas(size.width, size.height);
      paintBunch(px, k, 0xffe135, { tilt, bend }, { width: 40, height: 76 });
      const centroid = (test: (c: number) => boolean) => {
        let sx = 0;
        let n = 0;
        for (let y = 0; y < px.height; y++) for (let x = 0; x < px.width; x++) if (test(px.get(x, y)) && ++n) sx += x;
        return { x: sx / n - size.width / 2, n };
      };
      return { size, fruit: centroid((c) => c === 0xffe135), heart: centroid((c) => channels(c).r > channels(c).g + 30 && channels(c).b > channels(c).g) };
    };

    it('sizes a leaning bunch texture to hold the whole rotated bunch, even-sized and centred', () => {
      expect(bunchExtent(40, 76, { tilt: 0, bend: 0 })).toEqual({ width: 42, height: 78 });
      const leaning = bunchExtent(40, 76, { tilt: 35, bend: 0.1 });
      expect(leaning.width).toBeGreaterThan(42);
      expect([leaning.width % 2, leaning.height % 2]).toEqual([0, 0]);
    });

    it('draws the lean into the texture: a clockwise tilt swings the heart left of the hands, the mirrored tilt to the right', () => {
      const left = posed(35, 0);
      const right = posed(-35, 0);
      expect(left.heart.n).toBeGreaterThan(20);
      expect(left.heart.x).toBeLessThan(left.fruit.x);
      expect(right.heart.x).toBeGreaterThan(right.fruit.x);
    });

    it('bows the middle of a leaning bunch away from the stem, so its ends curve inward', () => {
      expect(posed(35, 0.1).fruit.x).toBeLessThan(posed(35, 0).fruit.x);
      expect(posed(-35, 0.1).fruit.x).toBeGreaterThan(posed(-35, 0).fruit.x);
    });

    it('lays a fallen hand on its side', () => {
      const px = new PixelCanvas(44, 24);
      paintFallenBunch(px, k, 0xffe135);

      expect(count(px, (_, x) => x > 30)).toBeGreaterThan(0);
      expect(count(px, (color) => color === 0xffe135)).toBeGreaterThan(20);
    });
  });
});
