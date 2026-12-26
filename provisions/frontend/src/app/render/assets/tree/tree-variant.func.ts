import { FruitSlot, TreeVisualDefinition } from '@farming/index';
import { createSeededRandom, hash, hashString } from '@core/graphics/seeded-random.func';
import { canopyCentre, TreeGeometry } from './tree-geometry.func';

/**
 * Hanging boughs: side (-1 left, 1 right), start as a fraction of the half-width from the centre, how far out it
 * arches (same unit), length as a fraction of the visible trunk height, width of its leaf tufts as a multiple. Two on
 * each side, the left ones a little shorter, so the tree is not mirrored. Each starts inside the crown, so the leaves hide where it leaves it.
 */
export interface BoughShape {
  side: number;
  start: number;
  reach: number;
  length: number;
  wide: number;
}

const BASE_BOUGHS: readonly BoughShape[] = [
  { side: 1, start: 0.5, reach: 0.72, length: 0.64, wide: 1 },
  { side: 1, start: 0.3, reach: 0.4, length: 0.42, wide: 1 },
  { side: -1, start: 0.46, reach: 0.66, length: 0.55, wide: 1 },
  { side: -1, start: 0.28, reach: 0.38, length: 0.36, wide: 1 },
];
/** Rows of the bough texture above the trunk top (fraction of the canopy height), behind the crown, where the boughs start. */
export const BOUGH_HEADROOM = 0.3;
/** A varied bough never reaches further out than this (fraction of the half-width), so its leaves stay in the texture. */
const MAX_BOUGH_REACH = 0.9;
/** Fruit within this distance (px) of a bough rides along with it when a variant moves the bough. */
const BOUGH_FRUIT_REACH_PX = 10;
const BOUGH_SAMPLES = 24;
const BOUGH_VISIBLE_FROM = 0.3;
const VARIANT_SALT = 0x7a3e;
const PICK_SALT = 0x51f1;

/** Per-tree shape: canopy size multipliers and the hanging boughs it draws. Variant 0 is the species' own shape. */
export interface TreeShapeVariant {
  width: number;
  height: number;
  boughs: readonly BoughShape[];
}

const BASE_VARIANT: TreeShapeVariant = { width: 1, height: 1, boughs: BASE_BOUGHS };

/** Trees whose data asks for hanging boughs and whose look can carry them: a woody trunk under a round crown. */
export function hasHangingBoughs(visual: TreeVisualDefinition): boolean {
  return visual.canopy.hangingBoughs && visual.trunk.style === 'woody' && visual.canopy.shape === 'round';
}

/**
 * Shape of variant `index` of a species: canopy width and height, and each bough's start, reach and length, each
 * scaled by a seeded factor within `±jitter` (0.15 = ±15%). Variant 0 is unchanged.
 */
export function treeShapeVariant(prefix: string, index: number, jitter: number): TreeShapeVariant {
  if (index <= 0 || jitter <= 0) return BASE_VARIANT;
  const rand = createSeededRandom(hash(hashString(prefix), index, VARIANT_SALT));
  const vary = () => 1 + (rand() * 2 - 1) * jitter;
  return {
    width: vary(),
    height: vary(),
    boughs: BASE_BOUGHS.map((b) => ({ ...b, start: b.start * vary(), reach: Math.min(MAX_BOUGH_REACH, b.reach * vary()), length: b.length * vary() })),
  };
}

/** Which shape variant a tree gets: seeded by its tile and planting day, so each newly planted tree draws its own. */
export function treeVariantIndex(seed: number, x: number, y: number, plantedOnDay: number, count: number): number {
  return count <= 1 ? 0 : hash(hash(seed, x, y), plantedOnDay | 0, PICK_SALT) % count;
}

/** Bough texture size (logical px): as wide as the tree, from the ground to `BOUGH_HEADROOM` into the crown. */
export function boughFrame(geometry: TreeGeometry): { width: number; height: number; head: number } {
  const head = Math.round(geometry.canopy.height * BOUGH_HEADROOM);
  return { width: Math.round(geometry.box.width / 2) * 2, height: geometry.trunk.height + head, head };
}

/** Point `t` (0 at the start inside the crown, 1 at the tip) of a bough, in bough-texture logical px. */
export function boughPoint(bough: BoughShape, frame: { width: number; height: number; head: number }, t: number): { x: number; y: number } {
  const half = frame.width / 2;
  const { side, start, reach, length } = bough;
  const p0 = { x: half + side * start * half, y: 0 };
  const p1 = { x: half + side * reach * half * 1.08, y: frame.head * 0.9 };
  const p2 = { x: half + side * reach * half, y: frame.head + (frame.height - frame.head) * length };
  return {
    x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * p1.x + t ** 2 * p2.x,
    y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * p1.y + t ** 2 * p2.y,
  };
}

/** Bough-texture px → crown px (origin at the canopy base); the bough texture stands on the ground under the tree. */
function boughToCrown(point: { x: number; y: number }, geometry: TreeGeometry, frame: { width: number; height: number }): { x: number; y: number } {
  return { x: point.x - frame.width / 2 - geometry.canopyBase.x, y: point.y - frame.height - geometry.canopyBase.y };
}

/**
 * Where a fruit slot lands on a varied tree, in crown px. A slot on a hanging bough (within reach of it on the
 * species' own shape) keeps its offset from the same point of the varied bough; any other slot scales with the canopy.
 */
export function variantSlotPosition(
  slot: FruitSlot,
  unitPx: number,
  base: TreeGeometry,
  varied: TreeGeometry,
  variant: TreeShapeVariant,
  boughs: boolean,
): { x: number; y: number } {
  const baseCentre = canopyCentre(base);
  const own = { x: baseCentre.x + slot.x * unitPx, y: baseCentre.y + slot.y * unitPx };
  if (boughs) {
    const baseFrame = boughFrame(base);
    let best = { bough: -1, t: 0, distance: BOUGH_FRUIT_REACH_PX };
    for (let index = 0; index < BASE_BOUGHS.length; index++) {
      // Only the part of a bough below the crown carries fruit; fruit higher up belongs to the canopy.
      for (let i = Math.ceil(BOUGH_SAMPLES * BOUGH_VISIBLE_FROM); i <= BOUGH_SAMPLES; i++) {
        const t = i / BOUGH_SAMPLES;
        const p = boughToCrown(boughPoint(BASE_BOUGHS[index], baseFrame, t), base, baseFrame);
        const distance = Math.hypot(p.x - own.x, p.y - own.y);
        if (distance <= best.distance) best = { bough: index, t, distance };
      }
    }
    if (best.bough >= 0) {
      const { bough, t } = best;
      const from = boughToCrown(boughPoint(BASE_BOUGHS[bough], baseFrame, t), base, baseFrame);
      const variedFrame = boughFrame(varied);
      const to = boughToCrown(boughPoint(variant.boughs[bough], variedFrame, t), varied, variedFrame);
      return { x: own.x + to.x - from.x, y: own.y + to.y - from.y };
    }
  }
  const centre = canopyCentre(varied);
  return { x: centre.x + slot.x * unitPx * variant.width, y: centre.y + slot.y * unitPx * variant.height };
}
