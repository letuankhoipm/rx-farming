import { hashUnit } from '@core/graphics/seeded-random.func';
import { PixelCanvas } from '../pixel-canvas';
import { BarkTones } from '../pixel-palette';

/**
 * Pixel-art model of an old, gnarled woody trunk (olive, `trunk.twisted`): it bends in an S, swells into knobs, flares
 * at the roots and carries bark furrows that spiral round it, with a few dark hollows. Paints into a `PixelCanvas` of
 * grid px; `TreeTextureFactory` adds the outline and the grass. The bend is zero at both ends, so the trunk meets the
 * crown and the ground where a straight one would.
 */

export interface TwistedTrunkOptions {
  cx: number;
  top: number;
  bottom: number;
  /** Trunk width in grid px. */
  body: number;
  /** Root flare on each side, in grid px. */
  spread: number;
  seed: number;
  /** Dark hollows in the bark (a mature trunk); absent = none. */
  hollows?: boolean;
}

/** Sideways bend of the S, as a fraction of the trunk width; a texture must be this much wider on each side. */
export const TWISTED_BEND = 0.32;
/** Knobs: how much the width swells and how many swellings run up the trunk. */
const KNOB = 0.1;
const KNOBS = 3;
/** Where the root flare starts (fraction of the height from the top). */
const ROOT_START = 0.6;
/** Spiral furrows: how many wind round the visible face, how steep they climb, and the width of a furrow and its lit ridge. */
const FURROWS = 1.7;
const FURROW_SLOPE = 0.55;
const FURROW = 0.14;
const RIDGE = 0.1;
/** Hollows: height (fraction from the top), offset across (fraction of the width) and size. */
const HOLLOWS: readonly { t: number; u: number; rx: number; ry: number }[] = [
  { t: 0.42, u: -0.12, rx: 0.17, ry: 0.07 },
  { t: 0.7, u: 0.16, rx: 0.1, ry: 0.045 },
];
const HOLLOW = 0x140c0c;

/** Sideways offset of the trunk axis at height `t` (0 top .. 1 foot), in grid px: an S that is zero at both ends. */
export function twistedBend(t: number, body: number, seed: number): number {
  const side = hashUnit(seed, 0, 0) < 0.5 ? -1 : 1;
  return Math.sin(t * Math.PI * 2) * body * TWISTED_BEND * side;
}

export function paintTwistedTrunk(px: PixelCanvas, k: number, bark: BarkTones, o: TwistedTrunkOptions): void {
  const span = Math.max(1, o.bottom - o.top);
  const phase = hashUnit(o.seed, 1, 1) * Math.PI * 2;
  const twist = hashUnit(o.seed, 2, 2);
  for (let y = o.top; y <= o.bottom; y++) {
    const t = (y - o.top) / span;
    const flare = Math.max(0, (t - ROOT_START) / (1 - ROOT_START));
    const knob = 1 + KNOB * Math.sin(t * Math.PI * KNOBS * 2 + phase);
    const half = (o.body / 2) * (0.85 + 0.15 * t) * knob + o.spread * flare ** 2;
    const axis = o.cx + twistedBend(t, o.body, o.seed);
    const left = Math.round(axis - half);
    const right = Math.round(axis + half);
    for (let x = left; x < right; x++) {
      const u = (x - left + 0.5) / (right - left);
      let tone = u < 0.28 ? bark.light : u < 0.64 ? bark.mid : bark.shadow;
      // A furrow climbs diagonally across the face; the bark just above it catches the light.
      const s = u * FURROWS - ((y - o.top) / Math.max(1, o.body)) * FURROW_SLOPE + twist;
      const f = s - Math.floor(s);
      if (f < FURROW && u > 0.06 && u < 0.94) tone = bark.crevice;
      else if (f < FURROW + RIDGE && u < 0.7) tone = u < 0.4 ? bark.pale : bark.light;
      px.set(x, y, tone);
    }
  }
  if (!o.hollows) return;
  HOLLOWS.forEach((h) => {
    const t = h.t;
    const cy = o.top + span * t;
    const cx = o.cx + twistedBend(t, o.body, o.seed) + h.u * o.body;
    const rx = Math.max(k, h.rx * o.body);
    const ry = Math.max(k, h.ry * span);
    px.fillEllipse(cx, cy, rx + k, ry + k, (nx, ny) => (nx + ny < 0 ? bark.pale : bark.shadow));
    px.fillEllipse(cx, cy, rx, ry, (nx, ny) => (ny > 0.55 && nx > -0.3 ? bark.crevice : HOLLOW));
  });
}
