import { lerpColor } from '../util/color.func';
import { createSeededRandom, hashUnit } from '../util/seeded-random.func';
import { PixelCanvas } from './pixel-canvas';
import { BarkTones, LeafTones, PIXEL_OUTLINE } from './pixel-palette';

/**
 * Pixel-art model of a herbaceous plant (banana-like): a soft pseudo-stem of stacked leaf sheaths, a crown of large
 * torn leaves, and fruit that hangs in bunches. Every function paints into a `PixelCanvas` of grid px (`k` grid px per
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

const FROND_SPREAD = (100 * Math.PI) / 180;
const FROND_ANGLE_JITTER = 0.12;
const FROND_FAN = 0.7;
/** Widest half-blade over the crown width. */
const FROND_HALF_WIDTH = 0.075;
/** Fraction of a frond that is bare stalk before the blade. */
const FROND_PETIOLE = 0.14;
/** Where along the blade (0..1 past the stalk) it is widest. */
const FROND_WIDEST = 0.3;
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
 * Fan of long, torn leaves rising from `crown.origin` and arching over: outer fronds are drawn first (behind, a
 * shade darker), upright ones last. Each frond gets its own outline so overlapping leaves stay readable.
 */
export function paintFronds(px: PixelCanvas, k: number, leaves: LeafTones, crown: FrondCrown): void {
  const rand = createSeededRandom(crown.seed);
  const { origin, count } = crown;
  const spread = crown.spread ?? FROND_SPREAD;
  const lift = crown.lift ?? 1;
  const half = Math.max(2 * k, px.width * FROND_HALF_WIDTH);
  const margin = half + FROND_MARGIN_PX * k;
  const reachX = Math.max(k, px.width / 2 - margin);
  const reachUp = Math.max(k, origin.y - margin);
  const reachDown = Math.max(0, px.height - k - origin.y);
  const clampX = (x: number) => Math.min(px.width - margin, Math.max(margin, x));
  const clampY = (y: number) => Math.min(px.height - k, Math.max(margin, y));

  // Fronds crowd toward the sides (|x|^FROND_FAN), so the crown is wider than it is tall.
  const angles = Array.from({ length: count }, (_, i) => {
    const x = count === 1 ? 0 : -1 + (2 * i) / (count - 1);
    return Math.sign(x) * Math.abs(x) ** FROND_FAN * spread + (rand() - 0.5) * FROND_ANGLE_JITTER;
  });
  const outerFirst = [...angles].sort((a, b) => Math.abs(b) - Math.abs(a));
  const outline = lerpColor(leaves.deep, PIXEL_OUTLINE, 0.55);

  outerFirst.forEach((angle, rank) => {
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const control = { x: clampX(origin.x + sin * reachX * 0.6), y: clampY(origin.y - reachUp * lift * (0.35 + 0.65 * Math.max(0, cos) ** 2)) };
    const tip = {
      x: clampX(origin.x + Math.sign(sin) * reachX * Math.abs(sin) ** 0.6),
      y: clampY(origin.y - reachUp * lift * cos * 0.95 + crown.droop * reachDown * Math.abs(sin) ** 1.5),
    };
    const back = rank < Math.floor(count / 2);
    const tones = back ? [leaves.deep, leaves.dark, leaves.mid] : [leaves.dark, leaves.mid, leaves.light];
    const layer = new PixelCanvas(px.width, px.height);
    const rib = _paintFrond(layer, k, { from: origin, control, tip }, half, tones, hashUnit(crown.seed, rank, 0));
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
function _paintFrond(layer: PixelCanvas, k: number, curve: Curve, half: number, tones: number[], phase: number): Point[] {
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
    const width = half * (u < FROND_WIDEST ? 0.55 + 0.45 * (u / FROND_WIDEST) : Math.max(0, 1 - ((u - FROND_WIDEST) / (1 - FROND_WIDEST)) ** 2.2));
    [-1, 1].forEach((side) => {
      const cut = ((along + (side + 1) * period * 0.37 + phase * period) / period) % 1;
      const reach = u > 0.08 && cut < FROND_TEAR_GAP ? width * FROND_TEAR_DEPTH : width;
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
