import { TreeTextureState, TreeVisualDefinition } from '@farming/index';

/** Fraction of the trunk the canopy overlaps, so the crown sits on the trunk top. */
const TRUNK_OVERLAP = 0.25;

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
 * origin; the canopy sits on the trunk top plus `canopy.offset`.
 */
export function treeGeometry(visual: TreeVisualDefinition, state: TreeTextureState, tileSize: number): TreeGeometry {
  const sizes = visual.canopy.sizeByState;
  const px = (fraction: number) => Math.max(1, Math.round(fraction * tileSize));
  const box = { width: px(sizes[state].width), height: px(sizes[state].height) };

  if (state === 'withered') {
    return { box, trunk: box, canopy: { width: 0, height: 0 }, canopyBase: { x: 0, y: -box.height } };
  }

  const widthRatio = sizes[state].width / sizes.mature.width;
  const heightRatio = sizes[state].height / sizes.mature.height;
  const trunk = { width: px(visual.trunk.width * widthRatio), height: Math.min(box.height - 1, px(visual.trunk.height * heightRatio)) };
  const overlap = Math.round(trunk.height * TRUNK_OVERLAP);
  const baseY = -(trunk.height - overlap) + Math.round(visual.canopy.offset.y * tileSize);
  const canopyHeight = Math.max(1, box.height - (trunk.height - overlap));
  return {
    box,
    trunk,
    canopy: { width: box.width, height: canopyHeight },
    canopyBase: { x: Math.round(visual.canopy.offset.x * tileSize), y: baseY },
  };
}

/** Canopy centre relative to the canopy base; apple slots are offsets from here. */
export function canopyCentre(geometry: TreeGeometry): { x: number; y: number } {
  return { x: 0, y: -geometry.canopy.height / 2 };
}
