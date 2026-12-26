import { LeafShape } from '@farming/index';
import { lerpColor } from '@core/graphics/color.func';
import { PixelCanvas } from '../pixel-canvas';
import { LeafTones, PIXEL_OUTLINE } from '../pixel-palette';

/**
 * Pixel-art leaves of climbing plants. `heart` and `palmate` leaves are one outline given by its radius around the leaf
 * centre; `lobed`, `pinnate` and `trifoliate` ones are built from blades. Each grid pixel is mapped back into the leaf,
 * so a leaf is crisp at any angle and size.
 */

export interface LeafLook {
  shape: Exclude<LeafShape, 'rib'>;
  /** Leaf centre and length in grid px, and the direction of its tip in radians (0 = right, π/2 = down). */
  x: number;
  y: number;
  size: number;
  angle: number;
  lobes: number;
  serrated: boolean;
  veins: boolean;
  /** A leaf behind the others is drawn one tone darker. */
  back?: boolean;
  /** A dead leaf has shrivelled to a narrow strip. */
  curled?: boolean;
}

/** Part of a compound or deeply cut leaf, in leaf lengths from the leaf centre (`u` along it, `v` across). */
interface Blade {
  u: number;
  v: number;
  angle: number;
  length: number;
  /** Half width. */
  half: number;
}

const LEAF_RIM = 0.55;
const LEAF_CURL = 0.5;
/** Distance from the centre of a leaf to its stalk, in leaf lengths. */
const HEART_ROOT = 0.2;
const BLADE_ROOT = 0.5;

/** Radii of one-piece leaves in leaf lengths, at the tip, the outer corners, the round base lobes and the notch at the stalk; the corners spread up to `side` from the tip. */
const HEART_SIDE = (78 * Math.PI) / 180;
const PALM_SIDE = (112 * Math.PI) / 180;
const LEAF_TIP_R = 0.56;
const HEART_CORNER_R = 0.5;
const PALM_CORNER_R = 0.44;
const BASE_ANGLE = (142 * Math.PI) / 180;
const HEART_BASE_R = 0.44;
const PALM_BASE_R = 0.36;
/** How deep the edge dips between two corners: heart leaves hardly, toothed palmate ones deeply (three lobes deepest). */
const HEART_DIP_R = 0.4;
const PALM_DIP_R = 0.29;
const PALM_THREE_DIP_R = 0.24;
const PALM_SMOOTH_DIP_R = 0.4;
/** A leaf without lobes narrows to its tip from shoulders this far round. */
const SHOULDER_ANGLE = (52 * Math.PI) / 180;
const SHOULDER_R = 0.4;
const POINTED_TIP_R = 0.62;
const LEAF_TEETH = 13;
const LEAF_TOOTH = 0.03;

/** Profile of a blade: where along it (0..1) it is widest, and tooth length (logical px) and depth (grid px). */
const BLADE_WIDEST = 0.36;
const LOBE_WIDEST = 0.62;
const BLADE_TAPER = 1.6;
const BLADE_MIN_HALF_PX = 1.5;
const BLADE_TOOTH_PX = 0.9;
const BLADE_TOOTH_DEPTH = 0.9;

/** Draws one leaf with its own dark contour, lit from the upper left. With `k` = 1 teeth and side veins are left out. */
export function paintVineLeaf(px: PixelCanvas, k: number, tones: LeafTones, leaf: LeafLook): void {
  const shades = leaf.back ? [tones.deep, tones.deep, tones.dark, tones.mid] : [tones.dark, tones.mid, tones.light, tones.spec];
  const rim = lerpColor(tones.deep, PIXEL_OUTLINE, LEAF_RIM);
  if (leaf.shape === 'heart' || leaf.shape === 'palmate') _paintPolarLeaf(px, k, leaf, shades, rim);
  else _paintBladedLeaf(px, k, leaf, shades, rim);
}

/** Where the stalk of a leaf meets it, in grid px. */
export function leafRoot(leaf: Pick<LeafLook, 'shape' | 'x' | 'y' | 'size' | 'angle'>): { x: number; y: number } {
  const back = leaf.size * (leaf.shape === 'heart' || leaf.shape === 'palmate' ? HEART_ROOT : BLADE_ROOT);
  return { x: leaf.x - Math.cos(leaf.angle) * back, y: leaf.y - Math.sin(leaf.angle) * back };
}

/** Distance from the leaf centre to its edge in leaf lengths, `angle` radians away from the tip. */
export function leafRadius(shape: 'heart' | 'palmate', lobes: number, angle: number, deep = true): number {
  const a = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  const sides = Math.max(0, Math.floor((lobes - 1) / 2));
  const palm = shape === 'palmate';
  const side = palm ? PALM_SIDE : HEART_SIDE;
  const cornerR = palm ? PALM_CORNER_R : HEART_CORNER_R;
  const baseR = palm ? PALM_BASE_R : HEART_BASE_R;
  if (sides > 0 && a <= side) {
    const dip = palm ? (!deep ? PALM_SMOOTH_DIP_R : sides === 1 ? PALM_THREE_DIP_R : PALM_DIP_R) : HEART_DIP_R;
    const step = side / sides;
    const i = Math.min(sides - 1, Math.floor(a / step));
    const t = a / step - i;
    const at = (n: number) => LEAF_TIP_R + (cornerR - LEAF_TIP_R) * (n / sides);
    const corner = at(i) + (at(i + 1) - at(i)) * t;
    return dip + (corner - dip) * Math.abs(2 * t - 1);
  }
  if (sides === 0 && a < SHOULDER_ANGLE) return POINTED_TIP_R + (SHOULDER_R - POINTED_TIP_R) * Math.sqrt(a / SHOULDER_ANGLE);
  const from = sides > 0 ? { a: side, r: cornerR } : { a: SHOULDER_ANGLE, r: SHOULDER_R };
  if (a <= BASE_ANGLE) return from.r + (baseR - from.r) * ((a - from.a) / (BASE_ANGLE - from.a));
  const t = (a - BASE_ANGLE) / (Math.PI - BASE_ANGLE);
  return baseR + (HEART_ROOT - baseR) * t * t;
}

/** Blades of a cut or compound leaf: side pairs first, the end one last. `lobes` counts them all. */
export function leafBlades(shape: 'lobed' | 'pinnate' | 'trifoliate', lobes: number): Blade[] {
  const pairs = shape === 'trifoliate' ? 1 : Math.max(1, Math.floor((lobes - 1) / 2));
  const sides = (blade: (t: number) => Blade): Blade[] =>
    Array.from({ length: pairs }, (_, i) => blade(pairs > 1 ? i / (pairs - 1) : 1)).flatMap((b) => [{ ...b, angle: -b.angle }, b]);
  switch (shape) {
    case 'lobed':
      return [...sides((t) => ({ u: -0.36 + 0.4 * t, v: 0, angle: 1.15 - 0.25 * t, length: 0.46 - 0.06 * t, half: 0.13 })), { u: -0.5, v: 0, angle: 0, length: 1, half: 0.15 }];
    case 'pinnate':
      return [...sides((t) => ({ u: -0.26 + 0.2 * t, v: 0, angle: 1.15, length: 0.32 + 0.06 * t, half: 0.1 })), { u: 0.06, v: 0, angle: 0, length: 0.46, half: 0.13 }];
    default:
      return [...sides(() => ({ u: -0.16, v: 0, angle: 1.35, length: 0.44, half: 0.17 })), { u: -0.1, v: 0, angle: 0, length: 0.6, half: 0.2 }];
  }
}

function _paintPolarLeaf(px: PixelCanvas, k: number, leaf: LeafLook, shades: readonly number[], rim: number): void {
  const { size, lobes } = leaf;
  const shape = leaf.shape === 'palmate' ? 'palmate' : 'heart';
  const cos = Math.cos(leaf.angle);
  const sin = Math.sin(leaf.angle);
  const squeeze = leaf.curled ? LEAF_CURL : 1;
  const inside = (x: number, y: number): boolean => {
    const dx = x + 0.5 - leaf.x;
    const dy = y + 0.5 - leaf.y;
    const u = dx * cos + dy * sin;
    const v = (dy * cos - dx * sin) / squeeze;
    const a = Math.atan2(v, u);
    const tooth = leaf.serrated && k > 1 ? (Math.floor((a / (2 * Math.PI)) * LEAF_TEETH * 2) % 2 === 0 ? LEAF_TOOTH : -LEAF_TOOTH / 2) : 0;
    return Math.hypot(u, v) <= size * (leafRadius(shape, lobes, a, leaf.serrated) + tooth);
  };
  const reach = Math.ceil(size * 0.7);
  for (let y = Math.floor(leaf.y) - reach; y <= leaf.y + reach; y++) {
    for (let x = Math.floor(leaf.x) - reach; x <= leaf.x + reach; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      const lit = -((x + 0.5 - leaf.x) * 0.6 + (y + 0.5 - leaf.y) * 0.8) / (size / 2);
      px.set(x, y, edge ? rim : lit > 0.15 ? shades[2] : lit > -0.45 ? shades[1] : shades[0]);
    }
  }
  if (!leaf.veins || leaf.curled) return;
  const root = leafRoot(leaf);
  const sides = Math.max(1, Math.floor((lobes - 1) / 2));
  const spread = shape === 'palmate' ? PALM_SIDE : HEART_SIDE;
  for (let i = -sides; i <= sides; i++) {
    if (k === 1 && i !== 0) continue;
    const corner = leaf.angle + (i * spread) / sides;
    const r = size * (i === 0 ? 0.42 : 0.32);
    const tip = { x: leaf.x + Math.cos(corner) * r, y: leaf.y + Math.sin(corner) * r };
    _vein(px, root, tip, i === 0 ? shades[3] : lerpColor(shades[1], shades[3], 0.55), rim);
  }
}

/** One px line over the leaf, never over its contour. */
function _vein(px: PixelCanvas, from: { x: number; y: number }, to: { x: number; y: number }, tone: number, rim: number): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y)));
  for (let s = 1; s <= steps; s++) {
    const x = Math.floor(from.x + ((to.x - from.x) * s) / steps);
    const y = Math.floor(from.y + ((to.y - from.y) * s) / steps);
    if (px.get(x, y) !== rim) px.set(x, y, tone);
  }
}

/** A `lobed` leaf is one outline round all its blades; the leaflets of a compound leaf each have their own. */
function _paintBladedLeaf(px: PixelCanvas, k: number, leaf: LeafLook, shades: readonly number[], rim: number): void {
  const { size } = leaf;
  const shape = leaf.shape as 'lobed' | 'pinnate' | 'trifoliate';
  const fused = shape === 'lobed';
  const cos = Math.cos(leaf.angle);
  const sin = Math.sin(leaf.angle);
  const reach = Math.ceil(size * 0.7) + 1;
  const tile = new PixelCanvas(reach * 2 + 2, reach * 2 + 2);
  const left = Math.floor(leaf.x) - reach;
  const top = Math.floor(leaf.y) - reach;
  const squeeze = leaf.curled ? LEAF_CURL : 1;
  const blades = leafBlades(shape, leaf.lobes);

  const root = leafRoot(leaf);
  if (!fused) {
    const end = blades[blades.length - 1];
    tile.line(root.x - left, root.y - top, leaf.x + cos * end.u * size - left, leaf.y + sin * end.u * size - top, k, k, rim);
    tile.line(root.x - left, root.y - top - 1, leaf.x + cos * end.u * size - left, leaf.y + sin * end.u * size - top - 1, 1, 1, shades[2]);
  }

  const stamp = (layer: PixelCanvas) => {
    // The contour goes round the blade instead of eating into it: a leaflet is only a few px wide.
    for (let y = 0; y < tile.height; y++) {
      for (let x = 0; x < tile.width; x++) {
        if (layer.filled(x, y)) tile.set(x, y, layer.get(x, y));
        else if (layer.filled(x - 1, y) || layer.filled(x + 1, y) || layer.filled(x, y - 1) || layer.filled(x, y + 1)) tile.set(x, y, rim);
      }
    }
  };
  const shared = new PixelCanvas(tile.width, tile.height);
  blades.forEach((blade) => {
    const layer = fused ? shared : new PixelCanvas(tile.width, tile.height);
    _paintBlade(layer, k, leaf, blade, shades, { left, top, cos, sin, squeeze, widest: fused ? LOBE_WIDEST : BLADE_WIDEST });
    if (!fused) stamp(layer);
  });
  if (fused) stamp(shared);

  for (let y = 0; y < tile.height; y++) for (let x = 0; x < tile.width; x++) if (tile.filled(x, y)) px.set(left + x, top + y, tile.get(x, y));
}

function _paintBlade(
  layer: PixelCanvas,
  k: number,
  leaf: LeafLook,
  blade: Blade,
  shades: readonly number[],
  o: { left: number; top: number; cos: number; sin: number; squeeze: number; widest: number },
): void {
  const { size } = leaf;
  const bc = Math.cos(blade.angle);
  const bs = Math.sin(blade.angle);
  const length = blade.length * size;
  const half = Math.max(BLADE_MIN_HALF_PX, blade.half * size);
  // Which half of the blade faces the light is the same all along it.
  const facing = leaf.angle + blade.angle;
  const lower = Math.sin(facing) * 0.6 - Math.cos(facing) * 0.8;
  for (let y = 0; y < layer.height; y++) {
    for (let x = 0; x < layer.width; x++) {
      const dx = x + 0.5 + o.left - leaf.x;
      const dy = y + 0.5 + o.top - leaf.y;
      const u = dx * o.cos + dy * o.sin - blade.u * size;
      const v = (dy * o.cos - dx * o.sin) / o.squeeze - blade.v * size;
      const along = u * bc + v * bs;
      const across = v * bc - u * bs;
      const t = along / length;
      if (t < 0 || t > 1) continue;
      const width = half * (t < o.widest ? Math.sqrt(t / o.widest) : 1 - ((t - o.widest) / (1 - o.widest)) ** BLADE_TAPER);
      const tooth = leaf.serrated && k > 1 && Math.floor(along / (BLADE_TOOTH_PX * k)) % 2 === 1 ? BLADE_TOOTH_DEPTH : 0;
      if (Math.abs(across) > Math.max(0.5, width - tooth)) continue;
      const vein = leaf.veins && !leaf.curled && Math.abs(across) < 0.5 && t < 0.75;
      layer.set(x, y, vein ? shades[leaf.shape === 'pinnate' ? 2 : 3] : across * lower > 0 ? shades[2] : shades[1]);
    }
  }
}
