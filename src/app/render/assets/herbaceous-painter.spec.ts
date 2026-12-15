import { barkTones, leafTones, stemTones } from './pixel-palette';
import { PixelCanvas } from './pixel-canvas';
import { bunchExtent, paintBunch, paintFallenBunch, paintFronds, paintPseudostem } from './herbaceous-painter';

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

    it('lights the midribs of the front fronds', () => {
      expect(count(crown(9), (color) => color === leaves.spec)).toBeGreaterThan(0);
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
