import { PixelCanvas } from '../pixel-canvas';
import { LeafTones } from '../pixel-palette';
import { hashUnit } from '@core/graphics/seeded-random.func';

/** Steps along a twig when its bent curve is traced. */
const TWIG_SEGMENTS = 10;
/** The first leaf sits this far along the twig, and leaves follow `TWIG_LEAF_STEP` leaf lengths apart, on alternate sides. */
const TWIG_FIRST_LEAF = 0.18;
const TWIG_LEAF_STEP = 0.42;
/** How far a leaf stands out from the twig (radians) and turns toward the ground (0..1). */
const TWIG_LEAF_SPREAD = 0.95;
const TWIG_LEAF_DROOP = 0.3;
/** Leaves near the tip are shorter: length at the tip over the length at the base. */
const TWIG_LEAF_TAPER = 0.7;
/** The leaves fanning out at the tip: their turn from the twig (radians) and size over a base leaf. */
const TWIG_TIP_FAN = [-0.55, 0, 0.55];
const TWIG_TIP_LEAF = 0.8;
/** Leaf half-width over its length (apple leaves are oval), and how full its shoulders are (higher = blunter). */
const SMALL_LEAF_WIDTH = 0.3;
const SMALL_LEAF_FULL = 0.6;
/** The half of a leaf facing the ground is this much darker, in tone steps; how much one leaf's tone differs from the next. */
const SMALL_LEAF_UNDERSIDE = 0.55;
const SMALL_LEAF_DITHER = 0.6;
/** Smallest leaf (canvas px) that shows a midrib. */
const SMALL_LEAF_RIB = 6;

/**
 * One long twig of small leaves (`canopy.twigLeaves`, apple), in canvas px: from its base (x, y), `length` px along
 * `angle`, turning `bend` radians toward the ground by its tip, carrying leaves `leaf` px long.
 */
export interface TwigSpray {
  x: number;
  y: number;
  angle: number;
  length: number;
  leaf: number;
  bend: number;
}

/** Points along the twig, base first: the direction turns toward straight down a little more at every step. */
export function twigPath(spray: TwigSpray): { x: number; y: number; angle: number }[] {
  const toDown = Math.atan2(Math.sin(Math.PI / 2 - spray.angle), Math.cos(Math.PI / 2 - spray.angle));
  const turn = Math.sign(toDown) * Math.min(Math.abs(toDown), spray.bend);
  const step = spray.length / TWIG_SEGMENTS;
  const points = [{ x: spray.x, y: spray.y, angle: spray.angle }];
  for (let i = 1; i <= TWIG_SEGMENTS; i++) {
    const prev = points[i - 1];
    const angle = spray.angle + turn * (i / TWIG_SEGMENTS) ** 1.5;
    points.push({ x: prev.x + Math.cos(angle) * step, y: prev.y + Math.sin(angle) * step, angle });
  }
  return points;
}

/**
 * A long, thin twig (`twig` colour) lined on alternate sides with small oval leaves, a fan of three at its tip. The twig
 * shows between the leaves, so the crown reads as many long shoots rather than round tufts. `lower` darkens the whole
 * spray, as the clumps of the other crowns are darker low in the crown and to the right.
 */
export function paintTwigSpray(px: PixelCanvas, spray: TwigSpray, leaves: LeafTones, twig: number, k: number, seed: number, lower: number): void {
  const path = twigPath(spray);
  const at = (t: number) => {
    const f = Math.min(TWIG_SEGMENTS - 1e-6, t * TWIG_SEGMENTS);
    const i = Math.floor(f);
    const a = path[i];
    const b = path[i + 1];
    const s = f - i;
    return { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s, angle: a.angle + (b.angle - a.angle) * s };
  };
  const droop = (angle: number) => angle + Math.atan2(Math.sin(Math.PI / 2 - angle), Math.cos(Math.PI / 2 - angle)) * TWIG_LEAF_DROOP;

  const leafList: { x: number; y: number; angle: number; length: number }[] = [];
  const step = (spray.leaf * TWIG_LEAF_STEP) / spray.length;
  let side = hashUnit(seed, 1, 1) > 0.5 ? 1 : -1;
  for (let t = TWIG_FIRST_LEAF; t < 0.9; t += step) {
    const p = at(t);
    const jitter = (hashUnit(seed, Math.round(t * 100), 7) - 0.5) * 0.35;
    leafList.push({ x: p.x, y: p.y, angle: droop(p.angle + side * TWIG_LEAF_SPREAD + jitter), length: spray.leaf * (1 - (1 - TWIG_LEAF_TAPER) * t) });
    side = -side;
  }
  const tip = path[path.length - 1];
  TWIG_TIP_FAN.forEach((turn) => leafList.push({ x: tip.x, y: tip.y, angle: droop(tip.angle + turn), length: spray.leaf * TWIG_TIP_LEAF }));

  for (let i = 1; i < path.length; i++) {
    const thick = i <= path.length / 3 ? Math.max(1, Math.round(k * 0.6)) : 1;
    px.line(path[i - 1].x, path[i - 1].y, path[i].x, path[i].y, thick, thick, twig);
  }
  // Lowest-hanging leaves first, so the upper ones lie over them.
  leafList
    .sort((a, b) => Math.sin(b.angle) - Math.sin(a.angle))
    .forEach((leaf, i) => paintSmallLeaf(px, leaf, leaves, seed + 31 * (i + 1), lower));
}

/**
 * One small oval leaf from its stalk end (x, y) along `angle`: a dark rim so the leaves stay apart, the half facing the
 * ground a tone darker and, on a leaf large enough, a pale midrib. Only the leaf's own box is visited, so a crown of
 * thousands of them stays cheap.
 */
export function paintSmallLeaf(px: PixelCanvas, leaf: { x: number; y: number; angle: number; length: number }, leaves: LeafTones, seed: number, lower: number): void {
  const tones = [leaves.deep, leaves.dark, leaves.mid, leaves.light];
  const cos = Math.cos(leaf.angle);
  const sin = Math.sin(leaf.angle);
  const width = Math.max(1, leaf.length * SMALL_LEAF_WIDTH);
  const rib = leaf.length >= SMALL_LEAF_RIB;
  // Leaves pointing up and to the left catch the light.
  // One tone per leaf, not per pixel: flat leaves inside their rims read cleaner and cost fewer pixel runs.
  const base = 2 - lower - (cos * 0.45 + sin * 0.75) * 0.7 + (hashUnit(seed, 0, 0) - 0.5) * SMALL_LEAF_DITHER;
  const tipX = leaf.x + cos * leaf.length;
  const tipY = leaf.y + sin * leaf.length;
  const x0 = Math.floor(Math.min(leaf.x, tipX) - width - 1);
  const x1 = Math.ceil(Math.max(leaf.x, tipX) + width + 1);
  const y0 = Math.floor(Math.min(leaf.y, tipY) - width - 1);
  const y1 = Math.ceil(Math.max(leaf.y, tipY) + width + 1);
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - leaf.y;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - leaf.x;
      const u = (dx * cos + dy * sin) / leaf.length;
      if (u < 0 || u > 1) continue;
      const v = dy * cos - dx * sin;
      const across = Math.abs(v);
      const half = width * (1 - (2 * u - 1) ** 2) ** SMALL_LEAF_FULL;
      if (across > half) continue;
      if (across > half - 0.7 || u > 0.95) {
        px.set(x, y, leaves.deep);
        continue;
      }
      let tone = base;
      if (v * cos > 0) tone -= SMALL_LEAF_UNDERSIDE;
      const midrib = rib && across < 0.5 && u < 0.85;
      if (midrib) tone += 1;
      const step = Math.max(0, Math.min(3, Math.round(tone)));
      px.set(x, y, step === 3 && midrib ? leaves.spec : tones[step]);
    }
  }
}
