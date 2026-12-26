import { lerpColor } from '@core/graphics/color.func';
import { barkTones, leafTones, PIXEL_OUTLINE, stemTones } from '@render/assets/pixel-palette';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { bunchExtent, grainStalk, grainStalkExtent, paintBlades, paintBunch, paintCanes, paintCoconut, paintFallenBunch, paintFronds, paintGrainStalk, paintLeafyStems, paintPanicle, paintPseudostem, PANICLE_RATIO, STALK_RATIO } from '@render/assets/plant/herbaceous-painter';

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

    it('grows a clump from a patch of ground: a round foot, wider in the middle row, with more leaves and thin ones', () => {
      const paint = (patch?: { width: number; depth: number }) => {
        const px = new PixelCanvas(128, 130);
        paintBlades(px, k, leaves, { origin: { x: 64, y: 129 }, count: 13, droop: 0.75, seed: 5, blade: 0.5, patch });
        return px;
      };
      const clump = paint({ width: 80, depth: 40 });
      const foot = (px: PixelCanvas, from: number, to: number) => count(px, (_c, x, y) => x >= from && x < to && y >= 108);

      expect(count(clump)).toBeGreaterThan(count(paint()) * 1.3);
      expect(foot(clump, 24, 40)).toBeGreaterThan(foot(paint(), 24, 40));
      // The front row is the narrow end of a round patch, and nothing grows outside the canvas edge.
      expect(rowWidth(clump, 127)).toBeLessThan(rowWidth(clump, 105));
      expect(count(clump, (_c, _x, y) => y < 20)).toBeGreaterThan(0);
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
      const size = bunchExtent(26, 64, { tilt, bend });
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

    it('reaches away from the stem: a clockwise lean points the grain left, the mirrored one right', () => {
      expect(grainX(ear(80))).toBeLessThan(0);
      expect(grainX(ear(-80))).toBeGreaterThan(0);
    });
  });

  describe('grain stalks', () => {
    const leans = [2, -6, 6, -13, 13];
    const length = (stalk: ReturnType<typeof grainStalk>, from: number, to: number) => {
      let sum = 0;
      let last = stalk.at(from);
      for (let i = 1; i <= 400; i++) {
        const p = stalk.at(from + ((to - from) * i) / 400);
        sum += Math.hypot(p.x - last.x, p.y - last.y);
        last = p;
      }
      return sum;
    };

    it('splits the length one third to two thirds between stalk and ear, in whole px measured along the curve', () => {
      expect(STALK_RATIO + PANICLE_RATIO).toBe(1);
      leans.forEach((lean) => {
        const s = grainStalk(12, lean);
        const total = s.stalk + s.ear;

        expect([s.stalk % 1, s.ear % 1]).toEqual([0, 0]);
        expect(s.stalk).toBe(Math.round(total * 0.335));
        expect(length(s, 0, s.stalk)).withContext(`stalk ${lean}`).toBeCloseTo(s.stalk, 0);
        expect(length(s, s.stalk, total)).withContext(`ear ${lean}`).toBeCloseTo(s.ear, 0);
      });
    });

    it('grows every stalk out of one root, upright there, and bends it more and more toward the tip', () => {
      const heading = (p: { dx: number; dy: number }) => Math.atan2(Math.abs(p.dx), -p.dy);
      leans.forEach((lean) => {
        const s = grainStalk(12, lean);
        const total = s.stalk + s.ear;
        const [root, middle, tip] = [0, total / 2, total].map((at) => s.at(at));

        expect([root.x, root.y]).toEqual([0, 0]);
        expect(heading(root)).toBeLessThan(0.3);
        expect(heading(middle)).toBeGreaterThan(heading(root));
        expect(heading(tip) - heading(middle)).toBeGreaterThan(heading(middle) - heading(root));
        expect(Math.sign(s.at(s.stalk).x)).toBe(Math.sign(lean));
      });
    });

    it('fans into a dome: the more a stalk leans, the lower and further out its ear hangs', () => {
      const tops = [2, 6, 13].map((lean) => {
        const s = grainStalk(12, lean);
        return s.at(s.stalk + s.ear);
      });

      expect(tops[0].y).toBeLessThan(tops[1].y);
      expect(tops[1].y).toBeLessThan(tops[2].y);
      expect(tops[0].x).toBeLessThan(tops[1].x);
      expect(tops[1].x).toBeLessThan(tops[2].x);
      // The outermost ear points down at its tip.
      const outer = grainStalk(12, 13);
      expect(outer.at(outer.stalk + outer.ear).dy).toBeGreaterThan(0);
    });

    it('carries more grains on a long ear instead of bigger ones', () => {
      const size = grainStalkExtent(12, 2);
      const px = new PixelCanvas(size.width * k, size.height * k);
      paintGrainStalk(px, k, 0xe0a43a, stemTones(0x7fae3c), 12, 2);
      const widths = Array.from({ length: px.height }, (_, y) => rowWidth(px, y));

      expect(Math.max(...widths)).toBeLessThanOrEqual(Math.ceil(grainStalk(12, 2).earWidth * k * 1.3));
    });

    it('paints an unbroken stalk from the texture centre up to the grains, inside its texture', () => {
      const size = grainStalkExtent(12, 13);
      const px = new PixelCanvas(size.width * k, size.height * k);
      paintGrainStalk(px, k, 0xe0a43a, stemTones(0x7fae3c), 12, 13);
      const s = grainStalk(12, 13);

      for (let at = 0; at <= s.stalk; at += 0.5) {
        const p = s.at(at);
        const x = Math.round(px.width / 2 + p.x * k);
        const y = Math.round(px.height / 2 + p.y * k);
        expect(px.filled(x, y) || px.filled(x - 1, y)).withContext(`at ${at}`).toBeTrue();
      }
      expect(count(px, (c) => c === 0xe0a43a)).toBeGreaterThan(100);
      expect(count(px, (_c, x, y) => x === 0 || y === 0 || x === px.width - 1)).toBe(0);
    });
  });

  describe('paintLeafyStems', () => {
    const herb = (stems: number, leafCount: number) => {
      const px = new PixelCanvas(52 * k, 76 * k);
      paintLeafyStems(px, k, {
        stems,
        leaves: leafCount,
        leaf: { shape: 'pinnate', lobes: 5, serrated: false, veins: true },
        leafSize: 16,
        stem: stemTones(0x6f9a45),
        tones: leaves,
        seed: 3,
      });
      return px;
    };
    const rows = (px: PixelCanvas) => Array.from({ length: px.height }, (_, y) => y).filter((y) => rowWidth(px, y) > 0);

    it('grows from one foot at the bottom centre up to near the top of its box', () => {
      const px = herb(4, 20);
      const bottom = px.height - 1;
      const foot = Array.from({ length: px.width }, (_, x) => x).filter((x) => px.filled(x, bottom));

      expect(foot.length).toBeGreaterThan(0);
      foot.forEach((x) => expect(Math.abs(x - px.width / 2)).toBeLessThan(4 * k));
      expect(Math.min(...rows(px))).toBeLessThan(px.height * 0.15);
    });

    it('keeps the lower stems bare and carries its leaves wide in the upper part', () => {
      const px = herb(4, 20);
      const low = rowWidth(px, Math.round(px.height * 0.9));
      const high = rowWidth(px, Math.round(px.height * 0.35));

      expect(low).toBeLessThan(px.width * 0.25);
      expect(high).toBeGreaterThan(px.width * 0.5);
    });

    it('draws its leaves in leaf tones and its stems in stem tones', () => {
      const px = herb(4, 20);
      const stem = stemTones(0x6f9a45);

      expect(count(px, (c) => c === leaves.mid || c === leaves.light)).toBeGreaterThan(0);
      expect(count(px, (c) => c === stem.mid)).toBeGreaterThan(0);
    });

    it('fills out as it grows: more stems and leaves cover more of the box', () => {
      expect(count(herb(1, 4))).toBeLessThan(count(herb(3, 12)));
      expect(count(herb(3, 12))).toBeLessThan(count(herb(4, 20)));
    });

    it('is the same every time for the same seed', () => {
      const a = herb(4, 20);
      const b = herb(4, 20);
      let same = true;
      for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) if (a.get(x, y) !== b.get(x, y)) same = false;

      expect(same).toBeTrue();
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
