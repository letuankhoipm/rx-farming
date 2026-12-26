import { barkTones } from '@render/assets/pixel-palette';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { paintTwistedTrunk, twistedBend, TWISTED_BEND } from '@render/assets/tree/twisted-trunk-painter';

function centreOf(px: PixelCanvas, y: number): number {
  let sum = 0;
  let n = 0;
  for (let x = 0; x < px.width; x++) if (px.filled(x, y)) (sum += x), n++;
  return n === 0 ? NaN : sum / n;
}

describe('twisted trunk painter (olive)', () => {
  const k = 2;
  const bark = barkTones(0x7a6e5e);
  const trunk = (seed = 3, hollows = true) => {
    const px = new PixelCanvas(80, 120);
    paintTwistedTrunk(px, k, bark, { cx: 40, top: 0, bottom: 119, body: 28, spread: 10, seed, hollows });
    return px;
  };

  it('bends in an S that meets the crown and the ground at the middle', () => {
    expect(twistedBend(0, 28, 3)).toBeCloseTo(0, 5);
    expect(twistedBend(1, 28, 3)).toBeCloseTo(0, 5);
    expect(Math.abs(twistedBend(0.25, 28, 3))).toBeCloseTo(28 * TWISTED_BEND, 5);
    expect(Math.sign(twistedBend(0.25, 28, 3))).toBe(-Math.sign(twistedBend(0.75, 28, 3)));
  });

  it('paints the trunk off-centre in its upper and lower halves, to opposite sides', () => {
    const px = trunk();
    const upper = centreOf(px, 30) - 40;
    const lower = centreOf(px, 85) - 40;
    expect(Math.abs(upper)).toBeGreaterThan(4);
    expect(Math.sign(upper)).toBe(-Math.sign(lower));
  });

  it('flares at the roots and carries furrows and hollows', () => {
    const px = trunk();
    const widthAt = (y: number) => Array.from({ length: px.width }, (_, x) => px.filled(x, y)).filter(Boolean).length;
    expect(widthAt(119)).toBeGreaterThan(widthAt(40) + 10);
    let crevice = 0;
    let dark = 0;
    for (let y = 0; y < px.height; y++) {
      for (let x = 0; x < px.width; x++) {
        if (px.get(x, y) === bark.crevice) crevice++;
        if (px.get(x, y) === 0x140c0c) dark++;
      }
    }
    expect(crevice).toBeGreaterThan(100);
    expect(dark).toBeGreaterThan(0);
    let plainDark = 0;
    const plain = trunk(3, false);
    for (let y = 0; y < plain.height; y++) for (let x = 0; x < plain.width; x++) if (plain.get(x, y) === 0x140c0c) plainDark++;
    expect(plainDark).toBe(0);
  });
});
