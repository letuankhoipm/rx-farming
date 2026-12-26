import { lerpColor } from '@core/graphics/color.func';
import { createSeededRandom, hashUnit } from '@core/graphics/seeded-random.func';
import { PixelCanvas } from '../pixel-canvas';
import { BarkTones, LeafTones, PIXEL_OUTLINE } from '../pixel-palette';
import { LeafLook, paintVineLeaf } from './vine-leaf-painter';

/**
 * Pixel-art model of a herbaceous plant (banana-like): a soft pseudo-stem of stacked leaf sheaths, a crown of large
 * torn leaves, and fruit that hangs in bunches; plus grasses (rice): a tuft of narrow blades and ears of grain. Every function paints into a `PixelCanvas` of grid px (`k` grid px per
 * logical px); `TreeTextureFactory` sizes the canvases from the tree geometry and turns them into textures.
 */

interface Point {
  x: number;
  y: number;
}

/** How far the stem foot flares out on each side, as a fraction of the stem width. */
export const PSEUDOSTEM_FOOT_FLARE = 0.18;
/** Sheath (stem segment) height over the stem width. */
const SHEATH_HEIGHT = 0.6;
/** Stem width at the top over the width at the foot. */
const STEM_TOP_WIDTH = 0.8;
/** Where (top 0 .. foot 1) the foot starts to flare. */
const STEM_FOOT_START = 0.88;
/** Sheath edges run diagonally by this fraction of a sheath across the stem. */
const SHEATH_TILT = 0.35;
const STEM_FIBRE_CHANCE = 0.18;

/** Canes in a clump; one cane's width over the clump width; node spacing over the cane width. */
const CANE_COUNT = 5;
const CANE_WIDTH = 0.19;
const CANE_NODE = 2.2;
/** How far the canes fan out: foot offset over the top offset, and how much shorter the outer canes are. */
const CANE_FOOT = 0.3;
const CANE_SHORT = 0.3;
/** Leaf scars hanging at a few nodes: chance per node, and dry tone over the cane colour. */
const CANE_SHEATH_CHANCE = 0.35;

/** Half the fan angle at droop 0; `droop` opens it further, down toward the stem, keeping the tips on the round outline. */
const FROND_SPREAD = (105 * Math.PI) / 180;
const FROND_DROOP_SPREAD = 0.45;
const FROND_MAX_ANGLE = Math.PI * 0.94;
const FROND_ANGLE_JITTER = 0.1;
/** How far a frond arches up (over its reach) before it falls to its tip; sideways fronds arch the most. */
const FROND_ARCH = 0.28;
/** Widest half-blade over the crown width. */
const FROND_HALF_WIDTH = 0.075;
/** Fraction of a frond that is bare stalk before the blade. */
const FROND_PETIOLE = 0.14;
/** Where along the blade (0..1 past the stalk) it is widest. */
const FROND_WIDEST = 0.3;
/** Blade width left when the rounded tip starts closing, and the exponent that keeps the end blunt (higher = rounder). */
const FROND_TIP_WIDTH = 0.5;
const FROND_TIP_ROUND = 5;
/** No tears on the last part of the blade, so the rounded end reads clean. */
const FROND_TIP_CLEAN = 0.88;
/**
 * Feather fronds (coconut): logical px between two leaflets, leaflet thickness at its root, angle to the midrib at the
 * stalk and at the tip, and how far leaflets sag. The outline tapers to a point 10% finer than a torn blade's.
 */
const LEAFLET_GAP_PX = 2.6;
const LEAFLET_THICK_PX = 1.4;
const LEAFLET_ANGLE = [1.15, 0.45];
const LEAFLET_SAG = 0.22;
const LEAFLET_TIP = 0.9;
/** Logical px between two tears along the blade, and the share of each period that is cut. */
const FROND_TEAR_PX = 3;
const FROND_TEAR_GAP = 0.28;
/** A tear cuts the blade down to this fraction of its width. */
const FROND_TEAR_DEPTH = 0.4;
/** Blade edges lean toward the tip, like the veins of a banana leaf. */
const FROND_SLANT = 0.5;
const FROND_MARGIN_PX = 2;

const BUNCH_TIERS = 4;
/** Finger offsets in a hand (outer first, so the inner ones overlap them), and finger radius over the bunch width. */
const BUNCH_FINGERS = [-1, 1, -0.33, 0.33];
const BUNCH_FINGER_RADIUS = 0.1;
/** A finger is this many hand spacings long, so each hand overlaps the one above it. */
const BUNCH_FINGER_LENGTH = 1.45;
/** Where the hands start (under the peduncle) and end, over the bunch height. */
const BUNCH_TOP = 0.07;
const BUNCH_FOOT = 0.56;
/** The lowest hand is this much narrower than the top one. */
const BUNCH_TAPER = 0.25;
const BUNCH_STALK = 0x5f8a2e;
/** Banana heart: purple bud at the bottom of the bunch, from `BUNCH_HEART_TOP` (over the height) to the foot. */
const BUNCH_HEART = 0x6e2a52;
const BUNCH_HEART_TOP = 0.7;
/** Widest half-width of the heart over the bunch width, where along it that is, and how far its tip bends aside. */
const BUNCH_HEART_WIDTH = 0.18;
const HEART_WIDEST = 0.3;
const HEART_BEND = 0.35;
const FALLEN_STALK = 0x6b5a2e;
const FRUIT_TIP = 0x2a1a08;
/** Finger outline darkness: strong enough that each finger of a crowded hand reads on its own. */
const FINGER_RIM = 0.72;

/** Coconut husk: colour of its worn top, fibre dash length in logical px and how often one shows, outline darkness. */
const HUSK_LIGHT = 0xf0c090;
const HUSK_FIBRE_PX = 2;
const HUSK_FIBRE_CHANCE = 0.3;
const HUSK_RIM = 0.8;

/** Grass tuft: widest half-blade over the tuft width, where along the blade that is, and its width at the root. */
const BLADE_HALF_WIDTH = 0.05;
const BLADE_WIDEST = 0.35;
const BLADE_ROOT_WIDTH = 0.5;
/** Blades leave the ground spread over this fraction of the tuft width. */
const BLADE_ROOT_SPREAD = 0.11;
/** Where a blade bends (fraction of its sideways reach) and how high (fraction of the tuft) an upright / a side one gets. */
const BLADE_BEND = 0.42;
const BLADE_UPRIGHT = 1;
const BLADE_SIDE_RISE = 0.74;
/** How far below the bend the tip of an outermost blade falls at droop 1. */
const BLADE_DROOP = 0.75;
/** Every other inner blade is a short one in front, so the foot of the tuft stays dense. */
const BLADE_SHORT = 0.5;
const BLADE_INNER = 0.6;
const BLADE_JITTER = 0.12;
/** How far the ends of the back and front rows curve in toward the middle one (over the depth), so the patch is round. */
const BLADE_ROW_CURVE = 0.3;
/** Rows of a tuft that grows from a patch of ground, back to front: how far forward (over the depth) and how wide (over the width). */
const BLADE_ROWS = [
  { forward: 0, wide: 0.72 },
  { forward: 0.5, wide: 1 },
  { forward: 1, wide: 0.72 },
];

/** Ear of grain: rows of kernels along the stalk, where they start (over the length), kernel length over the row spacing, radius over the ear width. */
const PANICLE_ROWS = 6;
const PANICLE_TOP = 0.2;
const PANICLE_GRAIN_LENGTH = 1.3;
const PANICLE_GRAIN_RADIUS = 0.19;
const PANICLE_STALK = 0x8a9a3a;
const PANICLE_RIM = 0.58;
const PANICLE_GRAIN_LIGHT = 0xfff0b8;

/** Grain stalk (rice): share of its length, along the curve, that is bare stalk and that is ear. */
export const STALK_RATIO = 0.335;
export const PANICLE_RATIO = 1 - STALK_RATIO;
/** Whole length (stalk and ear) over the fruit size, and the factor that tunes it. */
const STALK_LENGTH = 5.46;
export const STALK_LENGTH_SCALE = 1.4;
/** The slightest lean of a stalk, so the middle one still nods (degrees). */
const STALK_MIN_LEAN = 2;
/** Direction of the ear's tip, in degrees from straight up: this much, plus so many per degree of lean at the root, up to a limit. */
const STALK_NOD = 11;
const STALK_NOD_PER_LEAN = 12;
const STALK_NOD_MAX = 136;
/** Upper tangent of the parabola over its lower one: below 1 the stalk stays upright at the root and bends most near the ear. */
const STALK_TOP_HEAVY = 0.6;
/** Seeded variation of each stalk's length and lean (±). */
const STALK_JITTER = 0.06;
/** Stalk thickness in logical px at the root and under the ear; the ear's width over the fruit size. */
const STALK_ROOT_PX = 1.5;
const STALK_NECK_PX = 1;
const STALK_EAR_WIDTH = 0.95;
/** Distance between two rows of grain over the ear's width: a longer ear carries more grains, not bigger ones. */
const STALK_ROW_SPACING = 0.39;
const STALK_SAMPLES = 160;

/** How a bunch hangs: `tilt` in degrees clockwise, `bend` as a fraction of the bunch length (bowed away from the trunk). */
export interface BunchPose {
  tilt: number;
  bend: number;
}

const UPRIGHT: BunchPose = { tilt: 0, bend: 0 };
const RACHIS_SEGMENTS = 12;
const EXTENT_SAMPLES = 16;

export interface FrondCrown {
  /** Where the fronds leave the stem, in grid px. */
  origin: Point;
  count: number;
  /** 0..1: how far the outer tips hang below the origin. */
  droop: number;
  seed: number;
  /** Half the fan angle (radians); fronds at the edges point sideways or down. */
  spread?: number;
  /** How high the fronds rise before they bend (1 = all the room above the origin). */
  lift?: number;
  /** Blade width over the default (narrow grass-like leaves ≈ 0.35); default 1. */
  blade?: number;
  /** false: smooth, pointed blades without tears; default true. */
  torn?: boolean;
  /** true: each frond is a feather of separate leaflets; default false. */
  leaflets?: boolean;
  /** Grass tuft only: ground patch it grows from, `width` × `depth` grid px, `origin` being the middle of its front edge. */
  patch?: { width: number; depth: number };
}

/** Pseudo-stem of stacked leaf sheaths: tapered, foot slightly flared, each sheath lit at its top and creased at its lower lip. */
export function paintPseudostem(px: PixelCanvas, k: number, bark: BarkTones, o: { cx: number; top: number; bottom: number; body: number; seed: number }): void {
  const span = Math.max(1, o.bottom - o.top);
  const sheath = Math.max(3 * k, Math.round(o.body * SHEATH_HEIGHT));
  const ramp = [bark.crevice, bark.shadow, bark.mid, bark.light, bark.pale];
  for (let y = o.top; y <= o.bottom; y++) {
    const t = (y - o.top) / span;
    const foot = Math.max(0, (t - STEM_FOOT_START) / (1 - STEM_FOOT_START));
    const half = (o.body / 2) * (STEM_TOP_WIDTH + (1 - STEM_TOP_WIDTH) * t) + o.body * PSEUDOSTEM_FOOT_FLARE * foot ** 2;
    const left = Math.round(o.cx - half);
    const right = Math.round(o.cx + half);
    for (let x = left; x < right; x++) {
      const u = (x - left + 0.5) / Math.max(1, right - left);
      const shifted = y - o.top + Math.round((u - 0.5) * sheath * SHEATH_TILT);
      const row = ((shifted % sheath) + sheath) % sheath;
      const segment = Math.floor(shifted / sheath);
      let tone = u < 0.25 ? 3 : u < 0.68 ? 2 : 1;
      if (row < k) tone += 1;
      else if (row >= sheath - k) tone = 0;
      else if (row > sheath * 0.7 || hashUnit(o.seed, x, segment) < STEM_FIBRE_CHANCE) tone -= 1;
      px.set(x, y, ramp[Math.max(0, Math.min(ramp.length - 1, tone))]);
    }
  }
}

/**
 * Clump of jointed canes (sugarcane): `CANE_COUNT` canes rising from a tight foot and fanning out a little, the outer
 * ones shorter and behind. Each cane is lit on the left, ringed dark at every node with a pale waxy band just below,
 * and a few nodes carry a dry leaf scar. Each cane has its own outline so the clump reads cane by cane.
 */
export function paintCanes(px: PixelCanvas, k: number, bark: BarkTones, o: { cx: number; top: number; bottom: number; body: number; seed: number }): void {
  const rand = createSeededRandom(o.seed);
  const cane = Math.max(2 * k, o.body * CANE_WIDTH);
  const node = Math.max(3 * k, Math.round(cane * CANE_NODE));
  const reach = Math.max(0, o.body / 2 - cane / 2);
  const ramp = [bark.crevice, bark.shadow, bark.mid, bark.light, bark.pale];
  const dry = lerpColor(bark.pale, 0xc8b070, 0.6);
  const offsets = Array.from({ length: CANE_COUNT }, (_, i) => -1 + (2 * i) / (CANE_COUNT - 1)).sort((a, b) => Math.abs(b) - Math.abs(a));
  offsets.forEach((off) => {
    const top = Math.round(o.top + (o.bottom - o.top) * CANE_SHORT * Math.abs(off) * (0.7 + 0.6 * rand()));
    const topX = o.cx + off * reach;
    const footX = o.cx + off * reach * CANE_FOOT;
    const phase = Math.floor(rand() * node);
    const layer = new PixelCanvas(px.width, px.height);
    for (let y = top; y <= o.bottom; y++) {
      const t = (y - top) / Math.max(1, o.bottom - top);
      const x0 = topX + (footX - topX) * t;
      const left = Math.round(x0 - cane / 2);
      const right = Math.round(x0 + cane / 2);
      const row = (y - top + phase) % node;
      const index = Math.floor((y - top + phase) / node);
      for (let x = left; x < right; x++) {
        const u = (x - left + 0.5) / Math.max(1, right - left);
        let tone = u < 0.3 ? 3 : u < 0.72 ? 2 : 1;
        if (row < k) tone = 0;
        else if (row < 2 * k) tone = 4;
        layer.set(x, y, ramp[tone]);
      }
      // A dry leaf scar hangs off one side of some nodes.
      if (row === 0 && y > top + node && hashUnit(o.seed, Math.round(off * 10), index) < CANE_SHEATH_CHANCE) {
        const side = hashUnit(o.seed, index, Math.round(off * 10)) < 0.5 ? -1 : 1;
        for (let d = 0; d < 2 * k; d++) layer.set(side < 0 ? left - 1 - d : right + d, y + d + 1, dry);
      }
    }
    layer.outline(PIXEL_OUTLINE);
    _over(px, layer);
  });
}

/**
 * Round fan of long, torn leaves: evenly spaced around `crown.origin`, each arching up and out with its blunt tip on an
 * ellipse that fills the crown (up to the top and sides, down toward the stem as `droop` opens the fan). Outer fronds
 * are drawn first (behind, a shade darker), upright ones last; each has its own outline so overlaps stay readable.
 */
export function paintFronds(px: PixelCanvas, k: number, leaves: LeafTones, crown: FrondCrown): void {
  const rand = createSeededRandom(crown.seed);
  const { origin, count } = crown;
  const spread = crown.spread ?? FROND_SPREAD;
  const lift = crown.lift ?? 1;
  const half = Math.max((crown.blade ?? 1) < 1 ? 1.5 * k : 2 * k, px.width * FROND_HALF_WIDTH * (crown.blade ?? 1));
  const margin = half + FROND_MARGIN_PX * k;
  const reachX = Math.max(k, px.width / 2 - margin);
  const reachUp = Math.max(k, origin.y - margin);
  const reachDown = Math.max(0, px.height - k - origin.y);
  const clampX = (x: number) => Math.min(px.width - margin, Math.max(margin, x));
  const clampY = (y: number) => Math.min(px.height - k, Math.max(margin, y));

  const open = Math.min(FROND_MAX_ANGLE, spread * (1 + FROND_DROOP_SPREAD * crown.droop));
  const angles = Array.from({ length: count }, (_, i) => {
    const x = count === 1 ? 0 : -1 + (2 * i) / (count - 1);
    return x * open + (rand() - 0.5) * FROND_ANGLE_JITTER;
  });
  const outerFirst = [...angles].sort((a, b) => Math.abs(b) - Math.abs(a));
  const outline = lerpColor(leaves.deep, PIXEL_OUTLINE, 0.55);

  outerFirst.forEach((angle, rank) => {
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const reachY = cos >= 0 ? reachUp * lift : reachDown;
    const tip = { x: clampX(origin.x + sin * reachX), y: clampY(origin.y - cos * reachY) };
    const control = {
      x: clampX(origin.x + sin * reachX * 0.55),
      y: clampY(origin.y - cos * reachY * 0.55 - FROND_ARCH * reachUp * lift * Math.abs(sin)),
    };
    const back = rank < Math.floor(count / 2);
    const tones = back ? [leaves.deep, leaves.dark, leaves.mid] : [leaves.dark, leaves.mid, leaves.light];
    if (crown.leaflets) {
      _paintFeather(px, k, { from: origin, control, tip }, half, [...tones, back ? leaves.light : leaves.spec], outline);
      return;
    }
    const layer = new PixelCanvas(px.width, px.height);
    const rib = _paintFrond(layer, k, { from: origin, control, tip }, half, tones, hashUnit(crown.seed, rank, 0), crown.torn ?? true);
    _fillHoles(layer);
    layer.outline(outline);
    const ribColor = back ? leaves.light : leaves.spec;
    rib.forEach((p) => layer.filled(p.x, p.y) && layer.get(p.x, p.y) !== outline && layer.set(p.x, p.y, ribColor));
    _over(px, layer);
  });
}

/**
 * A hanging banana bunch: a short green peduncle on top, `BUNCH_TIERS` hands of fingers pointing up (each lower hand
 * in front of the one above, the bunch narrowing downward), then the green rachis carrying the purple banana heart
 * (the flower bud of overlapping bracts) at the very bottom.
 */
export function paintBunch(px: PixelCanvas, k: number, color: number, pose: BunchPose = UPRIGHT, upright?: { width: number; height: number }): void {
  const w = upright?.width ?? px.width;
  const h = upright?.height ?? px.height;
  const cx = w / 2;
  const top = h * BUNCH_TOP;
  const spacing = (h * BUNCH_FOOT - top) / BUNCH_TIERS;
  const reach = spacing * BUNCH_FINGER_LENGTH;
  const r = Math.max(k, w * BUNCH_FINGER_RADIUS);
  const heartTop = h * BUNCH_HEART_TOP;
  const place = _poser(w, h, pose, { x: px.width / 2, y: px.height / 2 });

  const rachis = new PixelCanvas(px.width, px.height);
  const thick = Math.max(2, k * 1.5);
  for (let i = 0; i < RACHIS_SEGMENTS; i++) {
    const a = place({ x: cx, y: ((heartTop + k) * i) / RACHIS_SEGMENTS });
    const b = place({ x: cx, y: ((heartTop + k) * (i + 1)) / RACHIS_SEGMENTS });
    rachis.line(a.x, a.y, b.x, b.y, thick, thick, BUNCH_STALK);
  }
  rachis.outline(lerpColor(BUNCH_STALK, PIXEL_OUTLINE, 0.6));
  _over(px, rachis);
  _heart(px, place, { x: cx, y: heartTop }, h - 1, w * BUNCH_HEART_WIDTH, k);

  for (let tier = 0; tier < BUNCH_TIERS; tier++) {
    const ty = top + spacing * (tier + 1) + r;
    const narrow = 1 - BUNCH_TAPER * (tier / Math.max(1, BUNCH_TIERS - 1));
    BUNCH_FINGERS.forEach((o) => {
      // Each finger bows outward and its tip turns back in: the C-curve of a banana on the bunch.
      const base = place({ x: cx + o * w * 0.16 * narrow, y: ty });
      const control = place({ x: cx + o * (w / 2 - r) * narrow, y: ty - reach * 0.55 });
      const tip = place({ x: cx + o * w * 0.27 * narrow, y: ty - reach });
      _finger(px, k, color, { from: base, control, tip }, r);
    });
  }
}

/**
 * Grass tuft (rice): narrow pointed blades rising from the ground at `crown.origin`. Inner blades stand upright, outer
 * ones arch over and drop their tips (`droop`). Tall blades are drawn first, short front ones last; each is folded
 * along its midrib (lit left half, shaded right half) and has its own outline. With `patch` the tuft is a clump: rows
 * of `count` blades spread over that patch of ground, the front ones over the back ones.
 */
export function paintBlades(px: PixelCanvas, k: number, leaves: LeafTones, crown: FrondCrown): void {
  const { patch } = crown;
  if (!patch) {
    _bladeRow(px, k, leaves, crown, px.width * BLADE_ROOT_SPREAD, px.width);
    return;
  }
  BLADE_ROWS.forEach(({ forward, wide }, i) => {
    const origin = { x: crown.origin.x, y: crown.origin.y - patch.depth * (1 - forward) };
    const width = px.width - patch.width * (1 - wide);
    _bladeRow(px, k, leaves, { ...crown, origin, seed: crown.seed + i }, (patch.width * wide) / 2, width, patch.depth * forward, patch.depth * BLADE_ROW_CURVE * (1 - 2 * forward));
  });
}

/** One row of blades rooted up to `rootReach` to either side of `crown.origin`, `width` across its tips; its tops stay `below` px under the canvas top and its ends stand `sag` px lower than its middle. */
function _bladeRow(px: PixelCanvas, k: number, leaves: LeafTones, crown: FrondCrown, rootReach: number, width: number, below = 0, sag = 0): void {
  const rand = createSeededRandom(crown.seed);
  const { origin, count, droop } = crown;
  const half = Math.max((crown.patch ? 1.1 : 1.5) * k, px.width * BLADE_HALF_WIDTH * (crown.blade ?? 1));
  const reachX = Math.max(k, width / 2 - half);
  const rise = Math.max(k, origin.y - below - k) * (crown.lift ?? 1);
  const outline = lerpColor(leaves.deep, PIXEL_OUTLINE, 0.45);

  const blades = Array.from({ length: count }, (_, i) => {
    const even = count === 1 ? 0 : -1 + (2 * i) / (count - 1);
    const x = Math.max(-1, Math.min(1, even + (rand() - 0.5) * BLADE_JITTER));
    const side = Math.abs(x);
    const short = i % 2 === 1 && side < BLADE_INNER;
    const top = (BLADE_UPRIGHT + (BLADE_SIDE_RISE - BLADE_UPRIGHT) * side) * (short ? BLADE_SHORT : 1) * (1 - rand() * BLADE_JITTER);
    return { x, side, short, top };
  }).sort((a, b) => Number(a.short) - Number(b.short) || a.side - b.side);

  blades.forEach(({ x, side, short, top }) => {
    const from = { x: origin.x + x * rootReach, y: origin.y + sag * side * side };
    const curve = {
      from,
      control: { x: from.x + x * (crown.patch ? Math.max(0, reachX - rootReach) : reachX) * BLADE_BEND, y: from.y - rise * top },
      tip: { x: crown.patch ? from.x + x * Math.max(0, reachX - rootReach) : origin.x + x * reachX * (short ? BLADE_INNER : 1), y: from.y - rise * top * (1 - BLADE_DROOP * droop * side * side) },
    };
    const tones = short ? [leaves.dark, leaves.mid, leaves.light] : side < BLADE_INNER ? [leaves.deep, leaves.dark, leaves.mid] : [leaves.dark, leaves.mid, leaves.light];
    const layer = new PixelCanvas(px.width, px.height);
    _paintBlade(layer, curve, half, tones);
    _fillHoles(layer);
    layer.outline(outline);
    _over(px, layer);
  });
}

/**
 * An ear of grain hanging from its neck at the top: a thin stalk with kernels on both sides, pointing to the tip,
 * narrowing into a single end kernel. `pose` works as for a bunch. Kernel tones come from `color`.
 */
export function paintPanicle(px: PixelCanvas, k: number, color: number, pose: BunchPose = UPRIGHT, upright?: { width: number; height: number }): void {
  const w = upright?.width ?? px.width;
  const h = upright?.height ?? px.height;
  const cx = w / 2;
  const top = h * PANICLE_TOP;
  const place = _poser(w, h, pose, { x: px.width / 2, y: px.height / 2 });

  const stalk = new PixelCanvas(px.width, px.height);
  const end = h - _grainLength(h - top);
  for (let i = 0; i < RACHIS_SEGMENTS; i++) {
    const a = place({ x: cx, y: (end * i) / RACHIS_SEGMENTS });
    const b = place({ x: cx, y: (end * (i + 1)) / RACHIS_SEGMENTS });
    stalk.line(a.x, a.y, b.x, b.y, k + 1, k + 1, PANICLE_STALK);
  }
  stalk.outline(lerpColor(PANICLE_STALK, PIXEL_OUTLINE, 0.4));
  _over(px, stalk);
  _grains(px, k, color, w, h - top, (across, along) => place({ x: cx + across, y: top + along }));
}

const _grainLength = (ear: number, rows = PANICLE_ROWS): number => (ear / (rows + 1)) * PANICLE_GRAIN_LENGTH;

/** The kernels of an ear `w` wide and `ear` long; `place` maps (across the ear, along it from its neck) into the canvas. */
function _grains(px: PixelCanvas, k: number, color: number, w: number, ear: number, place: (across: number, along: number) => Point, rows = PANICLE_ROWS): void {
  const r = Math.max(k, w * PANICLE_GRAIN_RADIUS);
  const spacing = ear / (rows + 1);
  const length = _grainLength(ear, rows);
  _kernel(px, color, place(0, ear - length), place(0, ear - 1), r);
  for (let row = rows - 1; row >= 0; row--) {
    const narrow = 1 - 0.3 * (row / (rows - 1));
    [-1, 1].forEach((side) => {
      // The two sides are staggered by half a row, like grains on a real ear.
      const along = spacing * (row + (side > 0 ? 0.5 : 0));
      const out = side * (w / 2 - r) * narrow;
      _kernel(px, color, place(out * 0.25, along), place(out, Math.min(ear - 1, along + length)), r);
    });
  }
}

/** A grain stalk rooted at (0, 0), y down: `stalk` + `ear` = its length along the curve, exactly. */
export interface GrainStalk {
  stalk: number;
  ear: number;
  earWidth: number;
  /** Point and unit direction at `s` px along the curve from the root. */
  at(s: number): { x: number; y: number; dx: number; dy: number };
}

/**
 * Lays out one grain stalk for a fruit size of `size` px, leaving the root `lean` degrees off vertical (positive =
 * right). It is one parabola arc: upright at the root, bending ever more toward the ear, whose weight pulls its tip
 * over. The more a stalk leans, the further it bows, so a fan of them from one root makes a dome. The length is split
 * `STALK_RATIO` : `PANICLE_RATIO` along the curve, in whole px.
 */
export function grainStalk(size: number, lean: number): GrainStalk {
  const side = lean < 0 ? -1 : 1;
  const vary = (salt: number) => 1 + (hashUnit(lean + 90, salt, 0) * 2 - 1) * STALK_JITTER;
  const total = Math.round(size * STALK_LENGTH * STALK_LENGTH_SCALE * vary(1));
  const stalk = Math.round(total * STALK_RATIO);
  const angle = Math.max(STALK_MIN_LEAN, Math.abs(lean) * vary(2));
  const heading = (degrees: number) => ({ x: side * Math.sin((degrees * Math.PI) / 180), y: -Math.cos((degrees * Math.PI) / 180) });
  const up = heading(angle);
  const over = heading(Math.min(STALK_NOD_MAX, STALK_NOD + STALK_NOD_PER_LEAN * angle));
  // A quadratic curve is a parabola arc tangent to both headings; it is measured once, then scaled to the wanted length.
  const unit: Curve = { from: { x: 0, y: 0 }, control: up, tip: { x: up.x + over.x * STALK_TOP_HEAVY, y: up.y + over.y * STALK_TOP_HEAVY } };
  const lengths = [0];
  let last = unit.from;
  for (let i = 1; i <= STALK_SAMPLES; i++) {
    const p = _at(unit, i / STALK_SAMPLES);
    lengths.push(lengths[i - 1] + Math.hypot(p.x - last.x, p.y - last.y));
    last = p;
  }
  const scale = total / lengths[STALK_SAMPLES];
  const at = (s: number) => {
    const wanted = Math.min(total, Math.max(0, s)) / scale;
    let i = 1;
    while (i < STALK_SAMPLES && lengths[i] < wanted) i++;
    const t = (i - 1 + Math.min(1, (wanted - lengths[i - 1]) / (lengths[i] - lengths[i - 1]))) / STALK_SAMPLES;
    const p = _at(unit, t);
    const tangent = _tangent(unit, t);
    return { x: p.x * scale, y: p.y * scale, dx: tangent.x, dy: tangent.y };
  };
  return { stalk, ear: total - stalk, earWidth: size * STALK_EAR_WIDTH, at };
}

/** Logical size of the texture of a grain stalk: its root lands on the centre, so the sprite stands and sways on it. */
export function grainStalkExtent(size: number, lean: number): { width: number; height: number } {
  const shape = grainStalk(size, lean);
  let x = 0;
  let y = 0;
  for (let i = 0; i <= EXTENT_SAMPLES; i++) {
    const p = shape.at(((shape.stalk + shape.ear) * i) / EXTENT_SAMPLES);
    x = Math.max(x, Math.abs(p.x));
    y = Math.max(y, Math.abs(p.y));
  }
  const margin = shape.earWidth / 2 + 2;
  return { width: 2 * Math.ceil(x + margin), height: 2 * Math.ceil(y + margin) };
}

/** Paints a grain stalk with its root at the canvas centre: a tapering green stalk (lit left, dark right), then the ear. */
export function paintGrainStalk(px: PixelCanvas, k: number, color: number, stem: BarkTones, size: number, lean: number): void {
  const shape = grainStalk(size, lean);
  const root = { x: px.width / 2, y: px.height / 2 };
  // `across` runs to the right of the stalk's direction of growth.
  const place = (across: number, along: number): Point => {
    const p = shape.at(along / k);
    return { x: root.x + p.x * k - p.dy * across, y: root.y + p.y * k + p.dx * across };
  };
  // The bare stalk runs on under the grains, up to the last kernel.
  const neck = shape.stalk * k;
  const rows = Math.max(2, Math.round(shape.ear / (shape.earWidth * STALK_ROW_SPACING)) - 1);
  const end = neck + shape.ear * k - _grainLength(shape.ear * k, rows);
  const steps = STALK_SAMPLES * k;
  for (let i = 0; i <= steps; i++) {
    const s = (end * i) / steps;
    const thick = Math.max(1, Math.round((STALK_ROOT_PX + (STALK_NECK_PX - STALK_ROOT_PX) * Math.min(1, s / neck)) * k));
    const p = place(0, s);
    const x = Math.round(p.x - thick / 2);
    const y = Math.round(p.y);
    for (let d = 0; d < thick; d++) px.set(x + d, y, d === 0 ? stem.light : d === thick - 1 ? stem.crevice : stem.mid);
  }
  _grains(px, k, color, shape.earWidth * k, shape.ear * k, (across, along) => place(across, neck + along), rows);
}

/** Logical size of the texture that holds an upright `width` × `height` bunch in `pose`, centred (even sizes). */
export function bunchExtent(width: number, height: number, pose: BunchPose): { width: number; height: number } {
  const place = _poser(width, height, pose, { x: 0, y: 0 });
  let x = 0;
  let y = 0;
  for (let i = 0; i <= EXTENT_SAMPLES; i++) {
    const t = i / EXTENT_SAMPLES;
    [
      { x: 0, y: t * height },
      { x: width, y: t * height },
      { x: t * width, y: 0 },
      { x: t * width, y: height },
    ].forEach((p) => {
      const q = place(p);
      x = Math.max(x, Math.abs(q.x));
      y = Math.max(y, Math.abs(q.y));
    });
  }
  return { width: 2 * Math.ceil(x) + 2, height: 2 * Math.ceil(y) + 2 };
}

/**
 * Maps a point of the upright bunch (`w` × `h`, origin at its top left) into the canvas: the spine bows by `bend` of
 * the bunch length away from the trunk, so both ends lean back toward it (a left bunch, `tilt` > 0, bulges left), then
 * the bunch turns `tilt` degrees clockwise about its centre, which lands on `centre`.
 */
function _poser(w: number, h: number, pose: BunchPose, centre: Point): (p: Point) => Point {
  const angle = (pose.tilt * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const bulge = -Math.sign(pose.tilt) * pose.bend * h;
  return (p) => {
    const s = Math.min(1, Math.max(0, p.y / h));
    const x = p.x - w / 2 + bulge * 4 * s * (1 - s);
    const y = p.y - h / 2;
    return { x: centre.x + x * cos - y * sin, y: centre.y + x * sin + y * cos };
  };
}

/**
 * Banana heart: a purple teardrop, round at the top and pointed at the bottom (bending a little), lit on the left,
 * with the edges of its overlapping bracts drawn as darker chevrons. Laid out upright, then placed with the bunch pose.
 */
function _heart(px: PixelCanvas, place: (p: Point) => Point, top: Point, bottom: number, half: number, k: number): void {
  const layer = new PixelCanvas(px.width, px.height);
  const light = lerpColor(BUNCH_HEART, 0xffffff, 0.28);
  const dark = lerpColor(BUNCH_HEART, PIXEL_OUTLINE, 0.35);
  const length = Math.max(1, bottom - top.y);
  const scale = Math.max(3 * k, Math.round(length / 4));
  for (let y = top.y; y <= bottom; y += 0.5) {
    const t = (y - top.y) / length;
    const width = half * (t < HEART_WIDEST ? Math.sqrt(t / HEART_WIDEST) : 1 - ((t - HEART_WIDEST) / (1 - HEART_WIDEST)) ** 1.6);
    const centre = top.x + half * HEART_BEND * t * t;
    for (let x = centre - width; x <= centre + width; x += 0.5) {
      const u = (x - (centre - width)) / Math.max(1, 2 * width);
      const edge = (Math.floor(y - top.y) - Math.round(Math.abs(x - centre) * 0.7)) % scale === scale - 1;
      const q = place({ x, y });
      layer.set(Math.round(q.x), Math.round(q.y), edge ? dark : u < 0.32 ? light : u > 0.7 ? dark : BUNCH_HEART);
    }
  }
  _fillHoles(layer);
  layer.outline(lerpColor(BUNCH_HEART, PIXEL_OUTLINE, 0.65));
  _over(px, layer);
}

/**
 * A whole coconut: a wide nut with a pale worn top, a shaded lower right and short fibre dashes running across the
 * husk. Every tone comes from `color`, so green and ripening nuts get the same husk.
 */
export function paintCoconut(px: PixelCanvas, k: number, color: number): void {
  const tones = [
    lerpColor(color, PIXEL_OUTLINE, 0.5),
    lerpColor(color, PIXEL_OUTLINE, 0.25),
    color,
    lerpColor(color, HUSK_LIGHT, 0.28),
    lerpColor(color, HUSK_LIGHT, 0.6),
  ];
  const rx = px.width / 2;
  const ry = px.height / 2;
  const dash = HUSK_FIBRE_PX * k;
  for (let y = 0; y < px.height; y++) {
    for (let x = 0; x < px.width; x++) {
      const nx = (x + 0.5 - rx) / rx;
      const ny = (y + 0.5 - ry) / ry;
      if (nx * nx + ny * ny > 1) continue;
      const lit = -(nx * 0.45 + ny * 0.9);
      const base = lit > 0.66 ? 4 : lit > 0.3 ? 3 : lit > -0.45 ? 2 : 1;
      // Dashes shift from row to row, so they read as fibres instead of columns.
      const roll = hashUnit(y, Math.floor((x + hashUnit(y, 1, 0) * dash) / dash), 7);
      const fibre = roll < HUSK_FIBRE_CHANCE ? -1 : roll > 1 - HUSK_FIBRE_CHANCE / 2 ? 1 : 0;
      px.set(x, y, tones[Math.max(0, Math.min(tones.length - 1, base + fibre))]);
    }
  }
  px.outline(lerpColor(color, PIXEL_OUTLINE, HUSK_RIM));
}

/** A fallen hand: three fingers lying on their side, stalk end to the left. */
export function paintFallenBunch(px: PixelCanvas, k: number, color: number): void {
  const { width: w, height: h } = px;
  const r = Math.max(k, h * 0.17);
  for (let i = 0; i < 3; i++) {
    const y = h * (0.32 + 0.17 * i);
    _finger(px, k, color, { from: { x: w * 0.14, y }, control: { x: w * 0.5, y: y + h * 0.22 }, tip: { x: w * 0.88, y: y - h * 0.1 } }, r);
  }
  const stub = new PixelCanvas(w, h);
  stub.line(w * 0.04, h * 0.5, w * 0.16, h * 0.5, Math.max(2, k * 1.5), Math.max(2, k * 1.5), FALLEN_STALK);
  stub.outline(lerpColor(FALLEN_STALK, PIXEL_OUTLINE, 0.6));
  _over(px, stub);
}

interface Curve {
  from: Point;
  control: Point;
  tip: Point;
}

function _at(c: Curve, t: number): Point {
  const a = (1 - t) * (1 - t);
  const b = 2 * (1 - t) * t;
  const d = t * t;
  return { x: a * c.from.x + b * c.control.x + d * c.tip.x, y: a * c.from.y + b * c.control.y + d * c.tip.y };
}

function _tangent(c: Curve, t: number): Point {
  const x = 2 * (1 - t) * (c.control.x - c.from.x) + 2 * t * (c.tip.x - c.from.x - (c.control.x - c.from.x));
  const y = 2 * (1 - t) * (c.control.y - c.from.y) + 2 * t * (c.tip.y - c.from.y - (c.control.y - c.from.y));
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
}

function _length(c: Curve): number {
  let length = 0;
  let last = c.from;
  for (let i = 1; i <= 16; i++) {
    const p = _at(c, i / 16);
    length += Math.hypot(p.x - last.x, p.y - last.y);
    last = p;
  }
  return length;
}

/** One frond: a thin stalk widening into a blade with tears on both edges; returns the midrib pixels. */
function _paintFrond(layer: PixelCanvas, k: number, curve: Curve, half: number, tones: number[], phase: number, torn: boolean): Point[] {
  const length = _length(curve);
  const steps = Math.max(8, Math.ceil(length * 2));
  const period = FROND_TEAR_PX * k;
  const rib: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = _at(curve, t);
    const tan = _tangent(curve, t);
    const normal = { x: -tan.y, y: tan.x };
    const along = t * length;
    rib.push({ x: Math.round(p.x), y: Math.round(p.y) });
    if (t < FROND_PETIOLE) {
      const stalk = Math.max(1, k * 0.75);
      for (let d = -stalk; d <= stalk; d += 0.5) layer.set(Math.round(p.x + normal.x * d), Math.round(p.y + normal.y * d), tones[1]);
      continue;
    }
    const u = (t - FROND_PETIOLE) / (1 - FROND_PETIOLE);
    const s = (u - FROND_WIDEST) / (1 - FROND_WIDEST);
    // Past its widest point a torn (banana) blade narrows a little, then closes in a blunt, rounded end; a whole
    // (sugarcane) blade tapers smoothly to a sharp point.
    const tail = torn ? (1 - (1 - FROND_TIP_WIDTH) * s) * Math.sqrt(Math.max(0, 1 - s ** FROND_TIP_ROUND)) : 1 - s;
    const width = half * (u < FROND_WIDEST ? 0.55 + 0.45 * (u / FROND_WIDEST) : tail);
    [-1, 1].forEach((side) => {
      const cut = ((along + (side + 1) * period * 0.37 + phase * period) / period) % 1;
      const reach = torn && u > 0.08 && u < FROND_TIP_CLEAN && cut < FROND_TEAR_GAP ? width * FROND_TEAR_DEPTH : width;
      const upper = normal.y * side < 0;
      for (let d = 0; d <= reach; d += 0.5) {
        const inner = d < reach * 0.45;
        const tone = upper ? (inner ? tones[2] : tones[1]) : inner ? tones[1] : tones[0];
        layer.set(Math.round(p.x + normal.x * side * d + tan.x * d * FROND_SLANT), Math.round(p.y + normal.y * side * d + tan.y * d * FROND_SLANT), tone);
      }
    });
  }
  return rib;
}

/**
 * One palm frond: a midrib with a row of narrow pointed leaflets on each side, leaning toward the tip. The contour goes
 * round every leaflet (drawn one px wider underneath), so the gaps between them stay dark and each one reads on its own.
 */
function _paintFeather(px: PixelCanvas, k: number, curve: Curve, half: number, tones: number[], outline: number): void {
  const length = _length(curve);
  const leaflets: { a: Point; b: Point; tone: number }[] = [];
  const pairs = Math.max(4, Math.round((length * (1 - FROND_PETIOLE)) / (LEAFLET_GAP_PX * k)));
  for (let i = 0; i < pairs; i++) {
    const u = i / pairs;
    const a = _at(curve, FROND_PETIOLE + (1 - FROND_PETIOLE) * u);
    const tan = _tangent(curve, FROND_PETIOLE + (1 - FROND_PETIOLE) * u);
    const s = Math.max(0, (u - FROND_WIDEST) / (1 - FROND_WIDEST));
    const tail = (1 - (1 - FROND_TIP_WIDTH * LEAFLET_TIP) * s) * Math.sqrt(1 - s ** (FROND_TIP_ROUND * LEAFLET_TIP));
    const reach = half * (u < FROND_WIDEST ? 0.6 + 0.4 * (u / FROND_WIDEST) : tail);
    const angle = LEAFLET_ANGLE[0] + (LEAFLET_ANGLE[1] - LEAFLET_ANGLE[0]) * u;
    const size = reach / Math.sin(LEAFLET_ANGLE[0]);
    [-1, 1].forEach((side) => {
      const x = tan.x * Math.cos(angle) - tan.y * side * Math.sin(angle);
      const y = tan.y * Math.cos(angle) + tan.x * side * Math.sin(angle);
      const upper = tan.x * side < 0;
      leaflets.push({ a, b: { x: a.x + x * size, y: a.y + (y + LEAFLET_SAG) * size }, tone: upper ? tones[2] : tones[1] });
    });
  }
  const thick = Math.max(1, Math.round(LEAFLET_THICK_PX * k));
  const steps = Math.max(8, Math.ceil(length * 2));
  const rib = Array.from({ length: steps + 1 }, (_, i) => _at(curve, i / steps));

  leaflets.forEach(({ a, b }) => px.line(a.x, a.y, b.x, b.y, thick + 2, 3, outline));
  rib.forEach((p) => px.line(p.x, p.y, p.x, p.y, k + 2, k + 2, outline));
  leaflets.forEach(({ a, b, tone }) => px.line(a.x, a.y, b.x, b.y, thick, 1, tone));
  rib.forEach((p) => px.line(p.x, p.y, p.x, p.y, 1, 1, tones[3]));
}

/** One grass blade: narrow at the root, widest low down, then tapering to a sharp tip; `tones` = shaded half, lit half, midrib. */
function _paintBlade(layer: PixelCanvas, curve: Curve, half: number, tones: number[]): void {
  const steps = Math.max(8, Math.ceil(_length(curve) * 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = _at(curve, t);
    const tan = _tangent(curve, t);
    // The normal always points left (or up on a flat stretch), toward the light.
    const flip = tan.y < 0 ? 1 : -1;
    const normal = { x: tan.y * flip, y: -tan.x * flip };
    const width = half * (t < BLADE_WIDEST ? BLADE_ROOT_WIDTH + (1 - BLADE_ROOT_WIDTH) * (t / BLADE_WIDEST) : 1 - ((t - BLADE_WIDEST) / (1 - BLADE_WIDEST)) ** 1.15);
    for (let d = -width; d <= width; d += 0.5) {
      const tone = d > width * 0.45 ? tones[2] : d > -width * 0.2 ? tones[1] : tones[0];
      layer.set(Math.round(p.x + normal.x * d), Math.round(p.y + normal.y * d), tone);
    }
  }
}

/** One grain: a plump teardrop from its base to its pointed tip, lit on the upper left. */
function _kernel(px: PixelCanvas, color: number, from: Point, to: Point, r: number): void {
  const light = lerpColor(color, PANICLE_GRAIN_LIGHT, 0.5);
  const shadow = lerpColor(color, PIXEL_OUTLINE, 0.22);
  const layer = new PixelCanvas(px.width, px.height);
  const steps = Math.max(4, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 1.5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const radius = Math.max(0.6, r * Math.sin(Math.PI * Math.min(1, 0.2 + 0.75 * t)));
    layer.fillEllipse(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, radius, radius, shadow);
  }
  // Lit by a second, shifted pass so a grain reads the same whichever way it points.
  for (const [tone, shift, size, end] of [[color, 0.2, 0.85, 1], [light, 0.35, 0.4, 0.7]]) {
    for (let i = 0; i <= steps * end; i++) {
      const t = i / steps;
      const radius = Math.max(0.5, r * size * Math.sin(Math.PI * Math.min(1, 0.2 + 0.75 * t)));
      layer.fillEllipse(from.x + (to.x - from.x) * t - r * shift, from.y + (to.y - from.y) * t - r * shift, radius, radius, tone);
    }
  }
  layer.outline(lerpColor(color, PIXEL_OUTLINE, PANICLE_RIM));
  _over(px, layer);
}

/** One banana finger along a curve: thick body, thinner tip with a dark end, lit on the upper left. */
function _finger(px: PixelCanvas, k: number, color: number, curve: Curve, r: number): void {
  const light = lerpColor(color, 0xffffff, 0.4);
  const shadow = lerpColor(color, PIXEL_OUTLINE, 0.3);
  const layer = new PixelCanvas(px.width, px.height);
  const steps = Math.max(6, Math.ceil(_length(curve) * 1.5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = _at(curve, t);
    const radius = r * (t < 0.15 ? 0.7 + 2 * t : 1 - 0.4 * t);
    layer.fillEllipse(p.x, p.y, radius, radius, (nx, ny) => (nx + ny < -0.7 ? light : nx + ny > 0.8 ? shadow : color));
  }
  layer.fillEllipse(curve.tip.x, curve.tip.y, Math.max(1, k * 0.5), Math.max(1, k * 0.5), lerpColor(color, FRUIT_TIP, 0.7));
  layer.outline(lerpColor(color, PIXEL_OUTLINE, FINGER_RIM));
  _over(px, layer);
}

/** Fills empty pixels closed in on three or four sides (gaps left between curve samples). */
function _fillHoles(layer: PixelCanvas): void {
  const fills: [number, number, number][] = [];
  for (let y = 0; y < layer.height; y++) {
    for (let x = 0; x < layer.width; x++) {
      if (layer.filled(x, y)) continue;
      const around = [layer.get(x - 1, y), layer.get(x + 1, y), layer.get(x, y - 1), layer.get(x, y + 1)].filter((c) => c !== -1);
      if (around.length >= 3) fills.push([x, y, around[0]]);
    }
  }
  fills.forEach(([x, y, c]) => layer.set(x, y, c));
}

/** Copies every filled pixel of `top` over `base` (same size). */
function _over(base: PixelCanvas, top: PixelCanvas): void {
  for (let y = 0; y < top.height; y++) for (let x = 0; x < top.width; x++) if (top.filled(x, y)) base.set(x, y, top.get(x, y));
}

/** Upright herb stems (`stems` canopy): how wide they fan out from the foot (radians either side of upright). */
const HERB_STEM_FAN = 0.42;
const HERB_STEM_JITTER = 0.12;
/** The outermost stems are this much shorter than the middle one. */
const HERB_STEM_OUTER_SHORT = 0.22;
/** Where along a stem (foot 0 .. top 1) the first leaf grows: the lower stem is bare, as on a potato plant. */
const HERB_LEAF_FROM = 0.32;
/** Angle between a side leaf and its stem, in radians. */
const HERB_LEAF_SPREAD = 0.95;
/** Stem thickness in logical px at the foot and at the top. */
const HERB_STEM_FOOT_PX = 1.1;
const HERB_STEM_TOP_PX = 0.6;
/** Every third leaf grows on the far side of its stem, one tone darker and behind it. */
const HERB_BACK_EVERY = 3;

/** One stem of a herb: a quadratic curve from the foot through `bend` to `top`, in grid px. */
interface HerbStem {
  foot: Point;
  bend: Point;
  top: Point;
}

/** A clump of soft upright stems from one foot, carrying compound leaves; see `paintLeafyStems`. */
export interface LeafyStems {
  stems: number;
  leaves: number;
  /** Look of one leaf, as a climber's (`paintVineLeaf`). */
  leaf: Pick<LeafLook, 'shape' | 'lobes' | 'serrated' | 'veins'>;
  /** Leaf length in logical px. */
  leafSize: number;
  stem: BarkTones;
  tones: LeafTones;
  seed: number;
}

/**
 * Herb of upright soft stems (potato, leafy vegetables): a few stems fan out from one foot at the bottom centre, curving
 * gently outward, bare low down and carrying compound leaves on alternate sides higher up, with one leaf at each top.
 * Leaves on the far side are drawn behind the stems. Fills a canvas of grid px standing on its bottom edge.
 */
export function paintLeafyStems(px: PixelCanvas, k: number, o: LeafyStems): void {
  const rand = createSeededRandom(o.seed);
  const size = Math.max(3 * k, o.leafSize * k);
  const margin = size * 0.42;
  const foot = { x: px.width / 2, y: px.height - 1 };
  const count = Math.max(1, o.stems);
  const stems = Array.from({ length: count }, (_, i): HerbStem => {
    const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    const lean = t * HERB_STEM_FAN + (rand() - 0.5) * HERB_STEM_JITTER;
    const height = (px.height - margin) * (1 - Math.abs(t) * HERB_STEM_OUTER_SHORT) * (0.92 + rand() * 0.08);
    const top = { x: _clamp(foot.x + Math.sin(lean) * height, margin, px.width - margin), y: px.height - height };
    // Upright at the foot, leaning more toward the top.
    const bend = { x: foot.x + (top.x - foot.x) * 0.25, y: foot.y - height * 0.6 };
    return { foot, top, bend };
  });

  // Leaves are dealt to the stems in turn; on each stem they climb from HERB_LEAF_FROM to the top, alternating sides.
  const perStem = stems.map((_, i) => Math.floor(o.leaves / stems.length) + (i < o.leaves % stems.length ? 1 : 0));
  const leaves = stems.flatMap((s, si) =>
    Array.from({ length: perStem[si] }, (_, j) => {
      const last = j === perStem[si] - 1;
      const u = last ? 1 : HERB_LEAF_FROM + ((1 - HERB_LEAF_FROM) * (j + 0.5)) / perStem[si];
      const side = (j + si) % 2 === 0 ? -1 : 1;
      const angle = _heading(s, u) + (last ? 0 : side * HERB_LEAF_SPREAD);
      const scale = last ? 0.85 : 1 - (1 - u) * 0.25;
      const leafSize = size * scale;
      const from = _along(s, u);
      const centre = {
        x: _clamp(from.x + Math.cos(angle) * leafSize * 0.5, margin, px.width - margin),
        y: Math.max(margin, from.y + Math.sin(angle) * leafSize * 0.5),
      };
      return { from, centre, angle, size: leafSize, back: !last && (si * 7 + j) % HERB_BACK_EVERY === 1 };
    }),
  );
  const paintLeaf = (leaf: (typeof leaves)[number]) => {
    const look: LeafLook = { ...o.leaf, x: leaf.centre.x, y: leaf.centre.y, size: leaf.size, angle: leaf.angle, back: leaf.back };
    const root = { x: leaf.centre.x - Math.cos(leaf.angle) * leaf.size * 0.5, y: leaf.centre.y - Math.sin(leaf.angle) * leaf.size * 0.5 };
    px.line(leaf.from.x, leaf.from.y, root.x, root.y, 1, 1, o.stem.mid);
    paintVineLeaf(px, k, o.tones, look);
  };

  leaves.filter((l) => l.back).forEach(paintLeaf);
  stems.forEach((s) => _paintHerbStem(px, k, s, o.stem));
  leaves
    .filter((l) => !l.back)
    .sort((a, b) => a.centre.y - b.centre.y)
    .forEach(paintLeaf);
}

function _along(s: HerbStem, u: number): Point {
  return {
    x: (1 - u) * (1 - u) * s.foot.x + 2 * u * (1 - u) * s.bend.x + u * u * s.top.x,
    y: (1 - u) * (1 - u) * s.foot.y + 2 * u * (1 - u) * s.bend.y + u * u * s.top.y,
  };
}

/** Direction of a stem at `u`, in radians (0 = right, -π/2 = up). */
function _heading(s: HerbStem, u: number): number {
  const a = _along(s, Math.max(0, u - 0.02));
  const b = _along(s, Math.min(1, u + 0.02));
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/** A soft stem tapering from foot to top, outlined, with a lit left edge. */
function _paintHerbStem(px: PixelCanvas, k: number, s: HerbStem, tones: BarkTones): void {
  const steps = Math.max(4, Math.ceil(px.height / (2 * k)));
  const point = (i: number) => _along(s, i / steps);
  const width = (i: number) => (HERB_STEM_FOOT_PX + (HERB_STEM_TOP_PX - HERB_STEM_FOOT_PX) * (i / steps)) * k;
  for (const [extra, color] of [[2, tones.crevice], [0, tones.mid]] as const) {
    for (let i = 0; i < steps; i++) {
      const a = point(i);
      const b = point(i + 1);
      px.line(a.x, a.y, b.x, b.y, width(i) + extra, width(i + 1) + extra, color);
    }
  }
  // Lit left edge.
  for (let i = 0; i < steps; i++) {
    const a = point(i);
    const b = point(i + 1);
    px.line(a.x - width(i) / 2 + 0.5, a.y, b.x - width(i + 1) / 2 + 0.5, b.y, 1, 1, tones.light);
  }
}

function _clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}
