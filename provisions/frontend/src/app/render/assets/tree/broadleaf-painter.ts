import { PixelCanvas } from '../pixel-canvas';
import { LeafTones } from '../pixel-palette';
import { hashUnit } from '@core/graphics/seeded-random.func';

/** Where the opposite leaf pairs sit along a twig (fraction of its length) and how far each pair spreads from it (radians). */
export const BROAD_PAIRS = [0.38, 0.72];
const BROAD_SPREAD = 1.15;
/** How far each leaf turns from its own direction toward the ground (0..1). */
const BROAD_DROOP = 0.3;
/** Leaves further up the twig are shorter: length at the tip over the length at the base. */
const BROAD_TAPER = 0.8;
/** The leaf at the twig end, over a full leaf. */
const BROAD_TIP_LEAF = 0.85;
/** Leaf half-width over its length: guava leaves are oblong, about twice as long as wide. */
export const BROAD_LEAF_WIDTH = 0.27;
/** Profile of the blade: higher = fuller shoulders and a blunter tip. */
const BROAD_LEAF_FULL = 0.55;
/** Side veins: where they leave the midrib (fraction of the length) and how far they run toward the tip per px out. */
const BROAD_VEINS = [0.26, 0.44, 0.62, 0.78];
const BROAD_VEIN_SLANT = 1.15;
/** Smallest leaf (canvas px) that still shows its side veins. */
const BROAD_VEIN_MIN = 10;
/** The half of a leaf facing the ground is this much darker, in tone steps. */
const BROAD_UNDERSIDE = 0.55;
const BROAD_DITHER = 0.45;

/** One twig of a broad-leaf crown, in canvas px: from its base, `length` px along `angle`, carrying leaves `leaf` px long. */
export interface LeafSpray {
  x: number;
  y: number;
  angle: number;
  length: number;
  leaf: number;
}

interface BroadLeaf {
  x: number;
  y: number;
  angle: number;
  length: number;
}

/** The leaves of a twig: opposite pairs along it and one at its end, drawn in this order (the ones hanging lowest first). */
export function sprayLeaves(spray: LeafSpray): BroadLeaf[] {
  const along = (t: number) => ({ x: spray.x + Math.cos(spray.angle) * spray.length * t, y: spray.y + Math.sin(spray.angle) * spray.length * t });
  const droop = (angle: number) => angle + Math.atan2(Math.sin(Math.PI / 2 - angle), Math.cos(Math.PI / 2 - angle)) * BROAD_DROOP;
  const leaves: BroadLeaf[] = [];
  BROAD_PAIRS.forEach((t) => {
    const length = spray.leaf * (1 - (1 - BROAD_TAPER) * t);
    [-1, 1].forEach((side) => leaves.push({ ...along(t), angle: droop(spray.angle + side * BROAD_SPREAD), length }));
  });
  leaves.push({ ...along(1), angle: droop(spray.angle), length: spray.leaf * BROAD_TIP_LEAF });
  return leaves.sort((a, b) => Math.sin(b.angle) - Math.sin(a.angle));
}

/**
 * A twig (`twig` colour, `k` px thick) with its opposite pairs of broad oval leaves. `lower` darkens the whole spray, as
 * the clumps of the other crowns are darker low in the crown and to the right.
 */
export function paintLeafSpray(px: PixelCanvas, spray: LeafSpray, leaves: LeafTones, twig: number, k: number, seed: number, lower: number): void {
  const tipX = spray.x + Math.cos(spray.angle) * spray.length;
  const tipY = spray.y + Math.sin(spray.angle) * spray.length;
  px.line(spray.x, spray.y, tipX, tipY, Math.max(1, Math.round(k)), 1, twig);
  sprayLeaves(spray).forEach((leaf, i) => paintBroadLeaf(px, leaf, leaves, seed + 31 * (i + 1), lower));
}

/**
 * One oval leaf from its stalk end (x, y) along `angle`: a dark rim so neighbouring leaves stay apart, the half facing the
 * ground a tone darker, a pale midrib, and pale side veins slanting toward the tip on a leaf large enough to show them.
 */
export function paintBroadLeaf(px: PixelCanvas, leaf: BroadLeaf, leaves: LeafTones, seed: number, lower: number): void {
  const tones = [leaves.deep, leaves.dark, leaves.mid, leaves.light];
  const cos = Math.cos(leaf.angle);
  const sin = Math.sin(leaf.angle);
  const width = Math.max(1, leaf.length * BROAD_LEAF_WIDTH);
  const rim = leaf.length >= BROAD_VEIN_MIN ? 1 : 0.6;
  const veins = leaf.length >= BROAD_VEIN_MIN;
  // Leaves pointing up and to the left catch the light.
  const facing = -(cos * 0.45 + sin * 0.75) * 0.7;
  const reach = leaf.length + width + 1;
  for (let y = Math.floor(leaf.y - reach); y <= Math.ceil(leaf.y + reach); y++) {
    for (let x = Math.floor(leaf.x - reach); x <= Math.ceil(leaf.x + reach); x++) {
      const dx = x + 0.5 - leaf.x;
      const dy = y + 0.5 - leaf.y;
      const u = (dx * cos + dy * sin) / leaf.length;
      const v = -dx * sin + dy * cos;
      if (u < 0 || u > 1) continue;
      const half = width * Math.max(0, 1 - (2 * u - 1) ** 2) ** BROAD_LEAF_FULL;
      const across = Math.abs(v);
      if (across > half) continue;
      if (across > half - rim || u > 0.97) {
        px.set(x, y, leaves.deep);
        continue;
      }
      let tone = 2 - lower + facing + (hashUnit(seed, x, y) - 0.5) * BROAD_DITHER;
      if (v * cos > 0) tone -= BROAD_UNDERSIDE;
      const midrib = across < 0.6 && u < 0.9;
      const vein = veins && across > 0.8 && BROAD_VEINS.some((at) => Math.abs(u - at - (across * BROAD_VEIN_SLANT) / leaf.length) * leaf.length < 0.55);
      if (midrib || vein) tone += 1;
      const step = Math.max(0, Math.min(3, Math.round(tone)));
      px.set(x, y, step === 3 && midrib && u > 0.2 && u < 0.6 ? leaves.spec : tones[step]);
    }
  }
}

/**
 * Fruit slots closer than `reach` (tile units, chained) form one group; returns the centre of each group, in data order of
 * its first slot. A broad-leaf crown puts a twig behind each, so the fruit hangs among leaves rather than in a gap.
 */
export function fruitGroups(slots: readonly { x: number; y: number }[], reach: number): { x: number; y: number; size: number }[] {
  const group = slots.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  slots.forEach((a, i) => slots.forEach((b, j) => j > i && Math.hypot(a.x - b.x, a.y - b.y) <= reach && (group[root(j)] = root(i))));
  const groups = new Map<number, { x: number; y: number; size: number }>();
  slots.forEach((slot, i) => {
    const g = groups.get(root(i)) ?? { x: 0, y: 0, size: 0 };
    groups.set(root(i), { x: g.x + slot.x, y: g.y + slot.y, size: g.size + 1 });
  });
  return [...groups.values()].map((g) => ({ x: g.x / g.size, y: g.y / g.size, size: g.size }));
}
