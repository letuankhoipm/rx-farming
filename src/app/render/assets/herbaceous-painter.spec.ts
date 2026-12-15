import { barkTones, leafTones } from './pixel-palette';
import { PixelCanvas } from './pixel-canvas';
import { paintBunch, paintFallenBunch, paintFronds, paintPseudostem } from './herbaceous-painter';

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
    it('fills a hanging bunch with fingers of the fruit colour and dark tips', () => {
      const px = new PixelCanvas(40, 36);
      paintBunch(px, k, 0xffe135);

      expect(count(px, (color) => color === 0xffe135)).toBeGreaterThan(50);
      expect(count(px, (color) => color === 0x2a1a08)).toBeGreaterThan(0);
    });

    it('lays a fallen hand on its side', () => {
      const px = new PixelCanvas(44, 24);
      paintFallenBunch(px, k, 0xffe135);

      expect(count(px, (_, x) => x > 30)).toBeGreaterThan(0);
      expect(count(px, (color) => color === 0xffe135)).toBeGreaterThan(20);
    });
  });
});
