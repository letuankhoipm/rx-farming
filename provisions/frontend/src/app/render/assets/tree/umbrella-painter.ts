import { createSeededRandom } from '@core/graphics/seeded-random.func';
import { barkTone } from './bark-grain';
import { PixelCanvas } from '../pixel-canvas';
import { BarkTones, LeafTones, PIXEL_OUTLINE } from '../pixel-palette';

/**
 * Pixel-art model of an umbrella crown (dragon tree, Dracaena draco): the trunk forks again and again into stout limbs,
 * and every limb ends in a dense rosette of stiff, sword-like leaves; the rosettes pack into a flat-topped dome. Paints
 * into a `PixelCanvas` of grid px (`k` grid px per logical px) as tall and wide as the canopy texture, whose bottom
 * centre is where the trunk enters it.
 */

export interface UmbrellaCrownOptions {
  /** Rosettes along the back row of the dome, one per limb end; the front row has one fewer. */
  rosettes: number;
  /** Trunk width in grid px where it enters the bottom of the texture. */
  trunk: number;
  seed: number;
}

interface Point {
  x: number;
  y: number;
}

/** Height (fraction of the texture, from the top) of the middle and of the outermost rosettes of the back row: a dome. */
const DOME_TOP = 0.24;
const DOME_SIDE = 0.42;
/** How far the outermost rosettes sit from the middle, as a fraction of the texture width. */
const DOME_HALF_WIDTH = 0.36;
/** The front row hangs this many rosette radii below the back row. */
const FRONT_ROW_DROP = 0.55;
/** Rosette radius (leaf length) over the texture width. */
const ROSETTE_RADIUS = 0.13;
/** Where the trunk forks first, and where the main limbs fork again (fractions of the height, from the top). */
const FIRST_FORK = 0.8;
const SECOND_FORK = 0.6;
/** Main limbs: how far apart they fork, as a fraction of the width. */
const LIMB_SPREAD = 0.2;
/** Leaves of one rosette: the upright fan and the older ones that droop. */
const FAN_LEAVES = 13;
const DROOP_LEAVES = 6;
/** Spread of the drooping leaves away from straight down (radians each side). */
const DROOP_SPREAD = 1.25;
const ANGLE_JITTER = 0.12;
/** Leaf width at its base, in logical px; it tapers to a point. */
const LEAF_WIDTH = 1.5;

/** Paints limbs and leaves; the caller adds nothing but the texture around it. */
export function paintUmbrellaCrown(px: PixelCanvas, k: number, leaves: LeafTones, bark: BarkTones, o: UmbrellaCrownOptions): void {
  const { width: w, height: h } = px;
  const rand = createSeededRandom(o.seed);
  const r = w * ROSETTE_RADIUS;
  const back = domeRow(w, h, Math.max(2, o.rosettes), 0);
  const front = domeRow(w, h, Math.max(1, o.rosettes - 1), r * FRONT_ROW_DROP);

  const wood = new PixelCanvas(w, h);
  paintLimbs(wood, k, h, w, o.trunk, back, bark, o.seed);

  const crown = new PixelCanvas(w, h);
  // Back to front: the back row first, then the lower front row over it.
  [...back, ...front].forEach((c) => paintRosette(crown, k, leaves, c, r, (c.y - h * DOME_TOP) / (h * (DOME_SIDE - DOME_TOP) + r), rand));
  crown.outline(PIXEL_OUTLINE);
  crown.underlay(wood);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (crown.filled(x, y)) px.set(x, y, crown.get(x, y));
}

/** Rosette centres of one row of the dome, evenly across it, higher in the middle; `drop` lowers the whole row. */
function domeRow(w: number, h: number, count: number, drop: number): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const u = count === 1 ? 0 : -1 + (2 * i) / (count - 1);
    return { x: w / 2 + u * w * DOME_HALF_WIDTH * (count === 1 ? 0 : 1), y: h * (DOME_TOP + (DOME_SIDE - DOME_TOP) * u * u) + drop };
  });
}

/**
 * Trunk stub, its first fork into three limbs, and a limb from the nearest of them to every rosette of the back row.
 * Thin limbs are painted first so each fork is covered by the thicker limb it grows from.
 */
function paintLimbs(wood: PixelCanvas, k: number, h: number, w: number, trunk: number, tips: readonly Point[], bark: BarkTones, seed: number): void {
  const base = { x: w / 2, y: h - 1 };
  const fork = { x: w / 2, y: h * FIRST_FORK };
  const thick = Math.max(3, trunk * 0.85);
  const limbs = [-1, 0, 1].map((side) => ({ x: w / 2 + side * w * LIMB_SPREAD, y: h * SECOND_FORK + Math.abs(side) * h * 0.03 }));
  tips.forEach((tip, i) => {
    const from = limbs.reduce((best, limb) => (Math.abs(limb.x - tip.x) < Math.abs(best.x - tip.x) ? limb : best));
    paintLimb(wood, k, from, tip, thick * 0.45, Math.max(2, thick * 0.3), bark, seed + 17 * (i + 1));
  });
  limbs.forEach((limb, i) => paintLimb(wood, k, fork, limb, thick * 0.7, thick * 0.5, bark, seed + 211 * (i + 1)));
  paintLimb(wood, k, base, fork, thick, thick * 0.8, bark, seed);
  wood.outline(PIXEL_OUTLINE, true);
}

/**
 * One tapered limb from `a` (`from` px thick) to `b` (`to` px thick), in the trunk's bark (`barkTone`): lit on the side
 * facing the upper left, shaded opposite, with ridges and grain running along it in columns that narrow with the taper.
 */
function paintLimb(wood: PixelCanvas, k: number, a: Point, b: Point, from: number, to: number, bark: BarkTones, seed: number): void {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 1) return;
  const dx = (b.x - a.x) / length;
  const dy = (b.y - a.y) / length;
  // Normal (-dy, dx), signed so that positive points toward the light (upper left).
  const lit = 0.6 * dy - 0.8 * dx >= 0 ? 1 : -1;
  const pad = Math.max(from, to) / 2 + 1;
  for (let y = Math.floor(Math.min(a.y, b.y) - pad); y <= Math.ceil(Math.max(a.y, b.y) + pad); y++) {
    for (let x = Math.floor(Math.min(a.x, b.x) - pad); x <= Math.ceil(Math.max(a.x, b.x) + pad); x++) {
      const px = x + 0.5 - a.x;
      const py = y + 0.5 - a.y;
      const along = Math.max(0, Math.min(length, px * dx + py * dy));
      const half = (from + (to - from) * (along / length)) / 2;
      const side = (-px * dy + py * dx) * lit;
      const back = px * dx + py * dy - along;
      if (side * side + back * back > half * half) continue;
      const u = Math.max(0, Math.min(1, (1 - side / half) / 2));
      wood.set(x, y, barkTone(bark, k, seed, u, Math.floor(u * from), along, true));
    }
  }
}

/**
 * One rosette: older leaves droop first (they sit behind), then the stiff upright fan. A leaf is lit by how much it faces
 * the upper left, and the rosettes low in the crown are darker. Each leaf gets a dark rim so the blades stay apart.
 */
function paintRosette(px: PixelCanvas, k: number, leaves: LeafTones, c: Point, r: number, lower: number, rand: () => number): void {
  const blades: { angle: number; length: number }[] = [];
  for (let i = 0; i < DROOP_LEAVES; i++) {
    const t = i / (DROOP_LEAVES - 1);
    blades.push({ angle: Math.PI / 2 + (t * 2 - 1) * DROOP_SPREAD + (rand() - 0.5) * ANGLE_JITTER, length: r * (0.55 + rand() * 0.2) });
  }
  for (let i = 0; i < FAN_LEAVES; i++) {
    blades.push({ angle: -Math.PI + ((i + 0.5) / FAN_LEAVES) * Math.PI + (rand() - 0.5) * ANGLE_JITTER, length: r * (0.75 + rand() * 0.35) });
  }
  const tones = [leaves.dark, leaves.mid, leaves.light];
  const width = Math.max(2, Math.round(LEAF_WIDTH * k));
  blades.forEach(({ angle, length }) => {
    const tip = { x: c.x + Math.cos(angle) * length, y: c.y + Math.sin(angle) * length };
    const lit = -Math.cos(angle) * 0.55 - Math.sin(angle) * 0.85;
    const tone = tones[Math.max(0, Math.min(2, Math.round(1 + lit * 1.1 - lower * 0.9 + (rand() - 0.5) * 0.6)))];
    px.line(c.x, c.y, tip.x, tip.y, width + 2, 2, leaves.deep);
    px.line(c.x, c.y, tip.x, tip.y, width, 1, tone);
  });
  px.fillEllipse(c.x, c.y, Math.max(2, r * 0.16), Math.max(2, r * 0.12), leaves.dark);
}
