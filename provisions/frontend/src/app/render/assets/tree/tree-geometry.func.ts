import { isClimbingVisual, TreeTextureState, TreeVisualDefinition } from '@farming/index';
import { climbHeight, supportFrame } from '../plant/climbing-geometry.func';

/** Fraction of the trunk the canopy overlaps, so the crown sits on the trunk top. */
const TRUNK_OVERLAP = 0.25;
/** Depth over width of the patch of ground a wide tuft grows from, as seen from the front. */
const PATCH_SQUASH = 0.5;

/** How far (px) the back row of a `blades` tuft `width` px wide stands above its front row; 0 = a single foot. */
export function tuftDepth(visual: TreeVisualDefinition, width: number): number {
  const { shape, fronds } = visual.canopy;
  return shape === 'blades' && fronds.spread ? 2 * Math.round((width * fronds.spread * PATCH_SQUASH) / 2) : 0;
}

/**
 * A woody tree with a broad-leaf crown whose limbs branch out from low on the trunk (`trunk.lowBranches`): its crown
 * texture reaches down to the ground, so the limbs can leave the trunk anywhere along it. Saplings keep their plain twig.
 */
export function crownReachesGround(visual: TreeVisualDefinition, state: TreeTextureState): boolean {
  const { shape } = visual.canopy;
  return visual.trunk.lowBranches === true && visual.canopy.broadLeaves === true && visual.trunk.style === 'woody' && (shape === 'round' || shape === 'oval') && (state === 'young' || state === 'mature');
}

export interface TreeGeometry {
  /** Whole-tree bounding box in px. */
  box: { width: number; height: number };
  trunk: { width: number; height: number };
  /** Canopy part size in px; zero-height for a withered tree (the bare branches live in the trunk texture). */
  canopy: { width: number; height: number };
  /** Canopy bottom-centre relative to the ground anchor (negative = up), in px. */
  canopyBase: { x: number; y: number };
}

/**
 * Pixel layout of one texture state, derived from tile-fraction data. The tree stands with its bottom-centre at the
 * origin; the canopy sits on the trunk top plus `canopy.offset`. `scale` (a per-tree shape variant) multiplies the canopy
 * width and height.
 */
export function treeGeometry(
  visual: TreeVisualDefinition,
  state: TreeTextureState,
  tileSize: number,
  scale: { width: number; height: number } = { width: 1, height: 1 },
): TreeGeometry {
  const sizes = visual.canopy.sizeByState;
  const px = (fraction: number) => Math.max(1, Math.round(fraction * tileSize));
  const box = { width: px(sizes[state].width), height: px(sizes[state].height) };

  if (state === 'withered') {
    return { box, trunk: box, canopy: { width: 0, height: 0 }, canopyBase: { x: 0, y: -box.height } };
  }

  const widthRatio = sizes[state].width / sizes.mature.width;
  const heightRatio = sizes[state].height / sizes.mature.height;
  const trunk = { width: px(visual.trunk.width * widthRatio), height: Math.min(box.height - 1, px(visual.trunk.height * heightRatio)) };
  const { shape, fronds } = visual.canopy;
  // A leaf fan (`fronds`, `blades`) can hang further down the stem (`fronds.drape`); its texture then reaches lower, toward the foot.
  // `basal_leaves` and `stems` grow from the ground itself, so their texture stands there and covers the whole stem height.
  const overlap = shape === 'basal_leaves' || shape === 'stems' || crownReachesGround(visual, state) ? trunk.height : Math.round(trunk.height * (shape === 'fronds' || shape === 'blades' ? Math.max(TRUNK_OVERLAP, fronds.drape) : TRUNK_OVERLAP));
  const baseY = -(trunk.height - overlap) + Math.round(visual.canopy.offset.y * tileSize);
  // A wide tuft stands on a patch of ground round the plant's foot, so its front row is rooted below that foot.
  const depth = tuftDepth(visual, box.width);
  // A shape variant scales the canopy only; the trunk keeps its size and the box grows or shrinks with the crown.
  const canopyHeight = Math.max(1, Math.round((box.height - (trunk.height - overlap)) * scale.height));
  const canopyWidth = Math.max(1, Math.round(box.width * scale.width));
  if (isClimbingVisual(visual)) {
    // A climber is tied to the top of its vine: the foliage hangs from there down to the bare foot, and a variant only
    // hangs lower or higher, so it never rises off the support. Young plants keep close to the post they climb.
    const top = Math.max(box.height, climbHeight(visual, state, tileSize));
    const height = Math.max(1, Math.min(top, Math.round((top + baseY) * scale.height)));
    const shift = Math.round(supportFrame(visual, tileSize).main * (1 - widthRatio));
    return {
      box: { width: canopyWidth, height: top },
      trunk,
      canopy: { width: canopyWidth, height },
      canopyBase: { x: Math.round(visual.canopy.offset.x * tileSize) + shift, y: height - top },
    };
  }
  return {
    box: { width: canopyWidth, height: canopyHeight + trunk.height - overlap },
    trunk,
    canopy: { width: canopyWidth, height: canopyHeight + depth },
    canopyBase: { x: Math.round(visual.canopy.offset.x * tileSize), y: baseY + depth / 2 },
  };
}

/** Canopy centre relative to the canopy base; apple slots are offsets from here. */
export function canopyCentre(geometry: TreeGeometry): { x: number; y: number } {
  return { x: 0, y: -geometry.canopy.height / 2 };
}
