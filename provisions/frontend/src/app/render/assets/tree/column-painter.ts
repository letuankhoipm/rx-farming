import { hashUnit } from '@core/graphics/seeded-random.func';
import { PixelCanvas } from '../pixel-canvas';
import { LeafTones, PIXEL_OUTLINE } from '../pixel-palette';

/**
 * Pixel-art model of a columnar crown (Italian cypress, Cupressus sempervirens): a tall, narrow flame of dense foliage
 * that comes to a point at the top, is widest a little below the middle and draws in slightly toward the foot, where a
 * sliver of trunk shows. The foliage is made of short upright sprays in staggered rows, lit from the upper left. Paints
 * into a `PixelCanvas` of grid px (`k` grid px per logical px) as tall and wide as the canopy texture.
 */

export interface ColumnCrownOptions {
  seed: number;
}

/** Where the crown is widest (0 top .. 1 foot), and how much narrower than that it is at its foot. */
const WIDEST_AT = 0.58;
const FOOT_NARROWING = 0.22;
/** How sharply the tip comes to a point (lower = more pointed). */
const TIP_SHAPE = 0.75;
/** Fraction of the texture left bare at the bottom, so the trunk shows under the foliage. */
const BARE_FOOT = 0.04;
/** Ragged silhouette: how far a row may poke out or fall in, as a fraction of the half-width. */
const EDGE_RAGGED = 0.14;
/** One spray of foliage, in logical px: width and height of the staggered cells. */
const SPRAY_WIDTH = 2.5;
const SPRAY_HEIGHT = 5;
/** Shading weights: across the crown (lit left), down the crown, the spray's own top-to-bottom, and dither. */
const LIGHT_ACROSS = 1.25;
const LIGHT_DOWN = 0.5;
const SPRAY_SHADE = 0.9;
const DITHER = 0.5;
const SPEC_CHANCE = 0.75;

/** Half-width of the crown (fraction of the texture's half-width) at height `t` (0 top .. 1 foot of the foliage). */
export function columnHalfWidth(t: number): number {
  if (t <= 0 || t > 1) return 0;
  const rise = Math.min(1, t / WIDEST_AT) ** TIP_SHAPE;
  const foot = Math.max(0, (t - WIDEST_AT) / (1 - WIDEST_AT));
  return rise * (1 - FOOT_NARROWING * foot * foot);
}

export function paintColumnCrown(px: PixelCanvas, k: number, leaves: LeafTones, o: ColumnCrownOptions): void {
  const { width: w, height: h } = px;
  const cx = w / 2;
  const bottom = h * (1 - BARE_FOOT);
  const tones = [leaves.deep, leaves.dark, leaves.mid, leaves.light];
  const sprayW = SPRAY_WIDTH * k;
  const sprayH = SPRAY_HEIGHT * k;

  for (let y = 0; y < bottom; y++) {
    const t = (y + 0.5) / bottom;
    // Rows of a few px share their raggedness, so the edge breaks into sprays rather than single pixels.
    const ragged = 1 + (hashUnit(o.seed, Math.floor(y / sprayH), 0) - 0.5) * 2 * EDGE_RAGGED;
    const half = (w / 2 - 1) * columnHalfWidth(t) * Math.min(1, ragged);
    for (let x = Math.floor(cx - half); x < Math.ceil(cx + half); x++) {
      const u = (x + 0.5 - cx) / Math.max(1, half);
      if (Math.abs(u) > 1) continue;
      // Sprays: staggered cells, each lighter at its top and darker at its foot.
      const row = Math.floor(y / sprayH);
      const shift = (row % 2) * sprayW * 0.5;
      const column = Math.floor((x + shift) / sprayW);
      const within = (y - row * sprayH) / sprayH;
      let v = 1.6 - u * LIGHT_ACROSS - t * LIGHT_DOWN - (within - 0.4) * SPRAY_SHADE;
      v += (hashUnit(o.seed + 1, column, row) - 0.5) * 0.8 + (hashUnit(o.seed + 2, x, y) - 0.5) * DITHER;
      // The rim curves away from the light: the outer columns fall into shadow.
      if (Math.abs(u) > 0.8) v -= 0.7;
      const tone = tones[Math.max(0, Math.min(3, Math.round(v)))];
      px.set(x, y, tone === leaves.light && u < -0.2 && hashUnit(o.seed + 3, x, y) > SPEC_CHANCE ? leaves.spec : tone);
    }
  }
  px.outline(PIXEL_OUTLINE);
}
