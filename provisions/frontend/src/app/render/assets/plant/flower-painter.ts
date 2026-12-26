import { BasalLeafShape, BloomForm, Ripeness } from '@farming/index';
import { createSeededRandom } from '@core/graphics/seeded-random.func';
import { PixelCanvas } from '../pixel-canvas';
import { BarkTones, LeafTones, PetalTones, petalTones, PIXEL_OUTLINE } from '../pixel-palette';

/**
 * Pixel-art model of a flower plant (tulip-like): broad leaves from the ground, and blooms that each stand on a stem of
 * their own. Everything is drawn pixel by pixel from formulas, also when it leans, so no finished picture is ever
 * rotated or scaled. Canvases are in grid px (`k` per logical px); every material has light, mid, shadow and a contour.
 */

interface Point {
  x: number;
  y: number;
}

interface Curve {
  from: Point;
  control: Point;
  tip: Point;
}

const DEGREES = Math.PI / 180;
const CURVE_STEPS = 48;

/** Basal leaves: how high they rise over the plant's box, and how much lower the middle one (in front) stays. */
const BASAL_RISE = 0.66;
const BASAL_FRONT_DROP = 0.3;
/** Root offset and upright first part of a leaf, over the half width its tip reaches. */
const BASAL_ROOT = 0.12;
const BASAL_CLASP = 0.35;
const BASAL_MARGIN_PX = 2;
/** Half width over the leaf length (never under the px minimum), where along the leaf it is widest, and its width at the root. */
const BASAL_HALF_WIDTH: Record<BasalLeafShape, number> = { lanceolate: 0.15, lyrate: 0.2 };
const BASAL_MIN_HALF_PX = 1.4;
const BASAL_WIDEST = 0.42;
const BASAL_ROOT_WIDTH = 0.6;
/** Lyrate leaf: where along it the round end lobe starts, how many side lobes come below it, how deep the cuts between them go, and its narrow stalk at the root. */
const LYRATE_HEAD = 0.56;
const LYRATE_LOBES = 3;
const LYRATE_CUT = 0.55;
const LYRATE_STALK = 0.14;
const LYRATE_STALK_WIDTH = 0.2;
/** A lone leaf leans a little to the right. */
const BASAL_LONE = 0.3;
const BASAL_JITTER = 0.12;
/** A spread clump: how much lower its front leaves stay. */
const BASAL_SPREAD_DROP = 0.35;
/** Limp leaves of a dead plant: height of the bend, and how far above the ground the tip ends (over the box). */
const BASAL_LIMP_RISE = 0.26;
const BASAL_LIMP_TIP = 0.06;

/** Head height over its width. */
const BLOOM_ASPECT: Record<BloomForm, number> = { cup: 1.25, daisy: 1, rosette: 0.95, spike: 2.6, trumpet: 1.2 };
/** How far each ripeness has come: stem length, head size, share of a closed bud that is still green, and the nod of the stem top in degrees. */
const BLOOM_STAGE: Record<Ripeness, { stalk: number; width: number; height: number; green: number; nod: number }> = {
  unripe: { stalk: 0.66, width: 0.6, height: 0.75, green: 0.62, nod: 14 },
  ripening: { stalk: 0.84, width: 0.72, height: 0.9, green: 0.25, nod: 7 },
  ripe: { stalk: 1, width: 1, height: 1, green: 0, nod: 0 },
};
/** Outer stems of a clump are shorter, by this fraction at 30 degrees of lean. */
const BLOOM_LEAN_SHORT = 0.2;
const BLOOM_STEM_MIN_PX = 1.5;
const BLOOM_EXTENT_MARGIN_PX = 2;
/** A picked flower keeps this much stem (logical px). */
const BLOOM_STUB_PX = 4;
/** Height of the dark blotch at the foot of a cup. */
const BLOOM_BLOTCH = 0.2;
const BLOOM_DISC = 0.34;

/** Petal outline: where along it is widest, and how pointed its tip is (higher = blunter). */
const PETAL_WIDEST = 0.45;
const PETAL_TIP = 2.2;
/** Light / shadow borders across a petal (-1 left .. 1 right). */
const PETAL_LIT = -0.3;
const PETAL_SHADED = 0.45;

/** Dead flower: its stems (side they fold to, reach over the half width, height over the box), where they bend and end over their height, the way the heads hang (degrees) and the shrunken head. */
const WITHERED_STEMS: readonly { side: number; reach: number; rise: number }[] = [
  { side: -1, reach: 0.62, rise: 0.98 },
  { side: 1, reach: 0.5, rise: 0.8 },
];
const WITHERED_BEND = 1.25;
const WITHERED_TIP = 0.62;
const WITHERED_HANG = 168;
const WITHERED_HEAD = 0.75;
const WITHERED_HEAD_WIDTH = 0.8;
const WITHERED_LEAVES = 2;
/** A dead spread clump is several such plants side by side: where each stands over the half spread. */
const WITHERED_CLUMP: readonly number[] = [-1, 1, 0];

export interface BasalTuft {
  shape: BasalLeafShape;
  count: number;
  seed: number;
  /** Dead leaves: bent over, with their tips on the ground. */
  limp?: boolean;
  /** Only the leaves behind the flower stems, or only those in front of them; absent = all. */
  part?: 'behind' | 'front';
  /** Width of the strip the leaves are rooted in, over the canvas width; absent = one foot. */
  spread?: number;
}

export interface BloomHead {
  form: BloomForm;
  ripeness: Ripeness;
  petals: number;
  tones: PetalTones;
  /** Green of the closed bud. */
  sepal: BarkTones;
  center?: number;
}

/** Where a head sits: the middle of its foot, the direction it grows in (degrees, positive = right) and its size. */
export interface BloomPose extends Point {
  angle: number;
  width: number;
  height: number;
}

export interface FlowerStem {
  /** Width of the open head, stem length and thickness in logical px; `lean` in degrees (positive = right). */
  size: number;
  stalk: number;
  thickness: number;
  lean: number;
}

/** From three leaves on, the middle one (every second one of a spread clump) stands in front of the flower stems and hides where they leave the ground. */
export const hasFrontLeaf = (count: number): boolean => count > 2;

/** Broad leaves from the bottom of the canvas: the outer ones behind, the middle one (or every second one of a spread clump) lower and in front. */
export function paintBasalLeaves(px: PixelCanvas, k: number, tones: LeafTones, o: BasalTuft): void {
  const rand = createSeededRandom(o.seed + 3);
  const foot = { x: px.width / 2, y: px.height - 1 };
  const reach = px.width / 2 - BASAL_MARGIN_PX * k;
  const split = hasFrontLeaf(o.count);
  const strip = split ? ((o.spread ?? 0) * px.width) / 2 : 0;
  const places = Array.from({ length: o.count }, (_, i) => ({ place: o.count === 1 ? BASAL_LONE : (i / (o.count - 1)) * 2 - 1, low: i % 2 === 1 }));
  places
    .sort((a, b) => (strip > 0 ? Number(a.low) - Number(b.low) : 0) || Math.abs(b.place) - Math.abs(a.place))
    .forEach(({ place, low }, index) => {
      const front = split && (strip > 0 ? low : index === o.count - 1);
      const drop = strip > 0 ? (low ? BASAL_SPREAD_DROP : 0) : split ? BASAL_FRONT_DROP * (1 - Math.abs(place)) : 0;
      const rise = px.height * BASAL_RISE * (1 - drop) * (1 - rand() * BASAL_JITTER);
      if (o.part && (o.part === 'front') !== front) return;
      // The middle leaf still leans aside, or it would read as a post.
      const out = (place === 0 ? BASAL_LONE : place) * (reach - strip);
      const base = foot.x + place * strip;
      const root = { x: base + out * BASAL_ROOT, y: foot.y };
      const curve: Curve = o.limp
        ? { from: root, control: { x: root.x + out * 0.6, y: foot.y - px.height * BASAL_LIMP_RISE * 2 }, tip: { x: base + out, y: foot.y - px.height * BASAL_LIMP_TIP } }
        : { from: root, control: { x: root.x + out * BASAL_CLASP, y: foot.y - rise * 0.8 }, tip: { x: base + out, y: foot.y - rise } };
      const half = Math.max(BASAL_MIN_HALF_PX * k, _length(curve) * BASAL_HALF_WIDTH[o.shape]);
      const leaf = new PixelCanvas(px.width, px.height);
      _band(leaf, curve, (t) => half * _leafWidth(t, o.shape), (across, offset) => {
        if (Math.abs(offset) < 0.5 && k > 1) return tones.light;
        return across < -0.55 ? tones.light : across < 0.1 ? tones.mid : tones.dark;
      });
      leaf.outline(PIXEL_OUTLINE, true);
      _over(px, leaf);
    });
}

/** Head size in logical px for an open width of `size`. */
export function bloomSize(form: BloomForm, ripeness: Ripeness, size: number): { width: number; height: number } {
  const stage = BLOOM_STAGE[ripeness];
  return { width: Math.round(size * stage.width), height: Math.round(size * BLOOM_ASPECT[form] * stage.height) };
}

/** Logical texture size of a flower on its stem: the root lands on the centre, so the sprite stands and sways on it. */
export function flowerStemExtent(stem: FlowerStem, form: BloomForm, ripeness: Ripeness): { width: number; height: number } {
  const { curve, head } = _layStem(stem, form, ripeness);
  const up = _heading(head.angle);
  const corners = [0, 1].flatMap((along) => [-0.5, 0.5].map((side) => ({ x: head.x + up.x * head.height * along - up.y * head.width * side, y: head.y + up.y * head.height * along + up.x * head.width * side })));
  const points = [curve.from, curve.control, curve.tip, ...corners];
  const reach = (axis: 'x' | 'y') => 2 * Math.ceil(Math.max(...points.map((p) => Math.abs(p[axis]))) + BLOOM_EXTENT_MARGIN_PX);
  return { width: reach('x'), height: reach('y') };
}

/** One whole flower, rooted at the canvas centre: a smooth unbranched stem with its head on top. */
export function paintFlowerStem(px: PixelCanvas, k: number, stem: FlowerStem, head: BloomHead): void {
  const laid = _layStem(stem, head.form, head.ripeness);
  const root = { x: px.width / 2, y: px.height / 2 };
  const place = (p: Point): Point => ({ x: root.x + p.x * k, y: root.y + p.y * k });
  const { curve } = laid;
  _paintStem(px, k, { from: root, control: place(curve.control), tip: place(curve.tip) }, stem.thickness, head.sepal);
  paintBloom(px, k, head, { ...place(laid.head), angle: laid.head.angle, width: laid.head.width * k, height: laid.head.height * k });
}

/** A picked flower lying on the ground: the open head with a stub of stem, filling the canvas. */
export function paintFallenBloom(px: PixelCanvas, k: number, thickness: number, head: BloomHead): void {
  const foot = { x: BLOOM_STUB_PX * k, y: px.height / 2 };
  _paintStem(px, k, { from: { x: k, y: foot.y }, control: { x: foot.x / 2, y: foot.y }, tip: foot }, thickness, head.sepal);
  paintBloom(px, k, head, { ...foot, angle: 90, width: px.height, height: px.width - foot.x });
}

/** Logical texture size of a fallen flower. */
export function fallenBloomSize(form: BloomForm, size: number): { width: number; height: number } {
  const head = bloomSize(form, 'ripe', size);
  return { width: head.height + BLOOM_STUB_PX, height: head.width };
}

/** A flower head: a closed bud until it is ripe, then the open bloom of its form. Sizes in grid px. */
export function paintBloom(px: PixelCanvas, k: number, head: BloomHead, pose: BloomPose): void {
  const part = _partPainter(px, k, pose, head.tones.rim);
  if (head.ripeness !== 'ripe') {
    _bud(part, head, BLOOM_STAGE[head.ripeness].green);
    return;
  }
  switch (head.form) {
    case 'cup':
      return _cup(part, head);
    case 'daisy':
      return _daisy(part, head);
    case 'rosette':
      return _rosette(part, head);
    case 'spike':
      return _spike(part, head);
    case 'trumpet':
      return _trumpet(part, head);
  }
}

/** Dead flower plant: yellow leaves on the ground and dry stems folded over, their shrivelled heads hanging. */
export function paintWitheredFlower(
  px: PixelCanvas,
  k: number,
  o: { leaves: LeafTones; stem: BarkTones; petals: PetalTones; form: BloomForm; petalCount: number; size: number; thickness: number; leaf: BasalLeafShape; seed: number; spread?: number },
): void {
  const foot = { x: px.width / 2, y: px.height - 1 };
  const head: BloomHead = { form: o.form, ripeness: 'ripe', petals: o.petalCount, tones: o.petals, sepal: o.stem };
  const { width, height } = bloomSize(o.form, 'ripe', o.size * WITHERED_HEAD);
  const strip = ((o.spread ?? 0) * px.width) / 2;
  const clump = strip > 0 ? WITHERED_CLUMP : [0];
  paintBasalLeaves(px, k, o.leaves, { shape: o.leaf, count: WITHERED_LEAVES * clump.length, seed: o.seed, limp: true, spread: o.spread });
  clump.forEach((place) => {
    const base = foot.x + place * strip;
    WITHERED_STEMS.forEach(({ side, reach, rise }) => {
      const tip = { x: base + side * reach * (px.width / 2 - strip), y: foot.y - px.height * rise * WITHERED_TIP };
      _paintStem(px, k, { from: { x: base + side * k, y: foot.y }, control: { x: base + side * k * 2, y: foot.y - px.height * rise * WITHERED_BEND }, tip }, o.thickness, o.stem);
      paintBloom(px, k, head, { ...tip, angle: side * WITHERED_HANG, width: width * k * WITHERED_HEAD_WIDTH, height: height * k });
    });
  });
}

/** Stem curve and head of a flower rooted at (0, 0), y down, in logical px. A bud nods; an open flower stands straight. */
function _layStem(stem: FlowerStem, form: BloomForm, ripeness: Ripeness): { curve: Curve; head: BloomPose } {
  const stage = BLOOM_STAGE[ripeness];
  const length = stem.stalk * stage.stalk * (1 - (BLOOM_LEAN_SHORT * Math.min(60, Math.abs(stem.lean))) / 30);
  const angle = stem.lean + stage.nod * (stem.lean < 0 ? -1 : 1);
  const out = _heading(stem.lean);
  const end = _heading(angle);
  const control = { x: out.x * length * 0.7, y: out.y * length * 0.7 };
  const tip = { x: control.x + end.x * length * 0.3, y: control.y + end.y * length * 0.3 };
  return { curve: { from: { x: 0, y: 0 }, control, tip }, head: { ...tip, angle, ...bloomSize(form, ripeness, stem.size) } };
}

function _paintStem(px: PixelCanvas, k: number, curve: Curve, thickness: number, tones: BarkTones): void {
  const layer = new PixelCanvas(px.width, px.height);
  const half = (Math.max(BLOOM_STEM_MIN_PX, thickness) * k) / 2;
  _band(layer, curve, () => half, (across) => (across < -0.2 ? tones.light : across < 0.3 ? tones.mid : tones.shadow));
  // A stem of two or three coarse pixels would be all contour.
  if (k > 1) layer.outline(tones.crevice);
  _over(px, layer);
}

/**
 * Paints one part of a head (a petal, a disc) from its formula. Formulas see the head's own frame: `u` -1..1 across,
 * `v` 0..1 from the foot to the top; each part gets its own contour so overlapping petals stay apart.
 */
type PartPainter = (inside: (u: number, v: number) => boolean, tone: (u: number, v: number) => number, rim?: number) => void;

function _partPainter(px: PixelCanvas, k: number, pose: BloomPose, contour: number): PartPainter {
  const up = _heading(pose.angle);
  const reach = Math.hypot(pose.width / 2, pose.height) + 1;
  return (inside, tone, rim = contour) => {
    const layer = new PixelCanvas(px.width, px.height);
    for (let y = Math.floor(pose.y - reach); y <= pose.y + reach; y++) {
      for (let x = Math.floor(pose.x - reach); x <= pose.x + reach; x++) {
        const dx = x + 0.5 - pose.x;
        const dy = y + 0.5 - pose.y;
        const u = (-dx * up.y + dy * up.x) / (pose.width / 2);
        const v = (dx * up.x + dy * up.y) / pose.height;
        if (inside(u, v)) layer.set(x, y, tone(u, v));
      }
    }
    // On a coarse grid a contour round every petal would eat the petals: only the edge against what is behind is darkened.
    if (k > 1) layer.outline(rim);
    else layer.shadeEdges(contour, contour, contour);
    _over(px, layer);
  };
}

/** A petal standing on the foot: its middle runs from the foot out to `at`, then to `tip`. */
function _petal(part: PartPainter, o: { at: number; tip: number; width: number; top: number; tone: (across: number, v: number) => number }): void {
  const axis = (t: number) => (t < PETAL_WIDEST ? o.at * Math.sin((t / PETAL_WIDEST) * (Math.PI / 2)) : o.at + ((o.tip - o.at) * (t - PETAL_WIDEST)) / (1 - PETAL_WIDEST));
  part(
    (u, v) => v >= 0 && v <= o.top && Math.abs(u - axis(v / o.top)) <= o.width * _petalWidth(v / o.top),
    (u, v) => o.tone((u - axis(v / o.top)) / Math.max(0.01, o.width * _petalWidth(v / o.top)), v),
  );
}

/** Tulip: inner petals peeking out between the outer ones, whose middle one stands in front; a dark blotch at the foot. */
function _cup(part: PartPainter, { petals, tones, center }: BloomHead): void {
  const outer = Math.ceil(petals / 2);
  const inner = petals - outer;
  const spread = (count: number) => Array.from({ length: count }, (_, i) => (count === 1 ? 0 : (i / (count - 1)) * 2 - 1)).sort((a, b) => Math.abs(b) - Math.abs(a));
  spread(inner).forEach((place) => _petal(part, { at: place * 0.3, tip: place * 0.4, width: 0.42, top: 1, tone: (across) => (across < PETAL_SHADED ? tones.light : tones.mid) }));
  spread(outer).forEach((place) =>
    _petal(part, {
      at: place * 0.46,
      tip: place * 0.66,
      width: 0.54,
      top: place === 0 ? 0.86 : 0.96,
      tone: (across, v) => (v < BLOOM_BLOTCH * (1 - Math.abs(across) * 0.5) && Math.abs(place) < 0.5 ? (center ?? tones.rim) : _side(tones, across + Math.max(0, place) * 0.4)),
    }),
  );
}

/** Rays round a disc, seen face on. */
function _daisy(part: PartPainter, { petals, tones, center }: BloomHead): void {
  _rays(part, petals, tones, { y: 0.5, rx: 1, ry: 0.5 });
  _disc(part, center, tones, { y: 0.5, rx: BLOOM_DISC, ry: BLOOM_DISC / 2 });
}

/** Rose: rings of round petals, each ring over the last one and closer to the heart. */
function _rosette(part: PartPainter, { petals, tones, center }: BloomHead): void {
  const rings = [
    { ring: 0.58, size: 0.42, count: petals, lift: 0 },
    { ring: 0.28, size: 0.36, count: Math.max(3, petals - 2), lift: 0.35 },
  ];
  rings.forEach(({ ring, size, count, lift }, index) => {
    for (let i = 0; i < count; i++) {
      const angle = ((i + index / 2) / count) * Math.PI * 2 - Math.PI / 2;
      const at = { u: Math.cos(angle) * ring, v: 0.5 + (Math.sin(angle) * ring) / 2 };
      part(
        (u, v) => ((u - at.u) / size) ** 2 + (((v - at.v) * 2) / size) ** 2 <= 1,
        (u, v) => _side(tones, (u - at.u) / size - (v - at.v) / size - lift),
      );
    }
  });
  _disc(part, center, tones, { y: 0.5, rx: 0.24, ry: 0.12 });
}

/** Lavender, lupin: rows of florets up the stem, smaller toward the top, the last ones still closed and green. */
function _spike(part: PartPainter, { petals: rows, tones, sepal }: BloomHead): void {
  const step = 1 / (rows + 0.5);
  for (let row = rows - 1; row >= 0; row--) {
    const t = row / rows;
    const width = 0.6 * (1 - t * 0.6);
    const closed = t > 0.82;
    [-0.6, 0.6, 0].forEach((side) => {
      const at = { u: side * (1 - t * 0.7), v: (row + (side === 0 ? 0.35 : 0.75)) * step };
      part(
        (u, v) => Math.abs(u) <= 1 && ((u - at.u) / width) ** 2 + ((v - at.v) / (step * 0.75)) ** 2 <= 1,
        (u, v) => (closed ? sepal.mid : _side(tones, (u - at.u) / width - (v - at.v) / step)),
      );
    });
  }
}

/** Lily, daffodil: a narrow tube opening into a wide mouth with pointed lobes and a dark throat. */
function _trumpet(part: PartPainter, { petals, tones, center }: BloomHead): void {
  part(
    (u, v) => v >= 0 && v < 0.75 && Math.abs(u) <= 0.16 + 0.5 * (v / 0.75) ** 2,
    (u, v) => _side(tones, u / (0.16 + 0.5 * (v / 0.75) ** 2)),
  );
  _rays(part, petals, tones, { y: 0.72, rx: 1, ry: 0.28 });
  _disc(part, center, tones, { y: 0.72, rx: 0.3, ry: 0.09 });
}

/** Petals all round a point, inside an ellipse; the far ones first. */
function _rays(part: PartPainter, count: number, tones: PetalTones, o: { y: number; rx: number; ry: number }): void {
  const half = Math.min(0.5, 2.2 / count);
  Array.from({ length: count }, (_, i) => ((i + 0.25) / count) * Math.PI * 2)
    .sort((a, b) => Math.sin(b) - Math.sin(a))
    .forEach((angle) => {
      const dir = { x: Math.cos(angle), y: Math.sin(angle) };
      const local = (u: number, v: number) => {
        const p = { x: u / o.rx, y: (v - o.y) / o.ry };
        return { along: p.x * dir.x + p.y * dir.y, across: p.y * dir.x - p.x * dir.y, x: p.x, y: p.y };
      };
      part(
        (u, v) => {
          const { along, across } = local(u, v);
          return along >= 0 && along <= 1 && Math.abs(across) <= half * _petalWidth(0.2 + along * 0.8);
        },
        (u, v) => {
          const p = local(u, v);
          return p.along < BLOOM_DISC + 0.1 ? tones.shadow : _side(tones, (p.x - p.y) * 0.6);
        },
      );
    });
}

function _disc(part: PartPainter, center: number | undefined, tones: PetalTones, o: { y: number; rx: number; ry: number }): void {
  const disc = center === undefined ? { light: tones.shadow, mid: tones.rim, shadow: tones.rim, rim: tones.rim } : petalTones(center);
  part(
    (u, v) => (u / o.rx) ** 2 + ((v - o.y) / o.ry) ** 2 <= 1,
    (u, v) => _side(disc, (u / o.rx - (v - o.y) / o.ry) * 0.8),
    disc.rim,
  );
}

/** Closed bud, plump below and pointed on top: green sepals up to a ragged edge, petal colour above, one petal seam. */
function _bud(part: PartPainter, { tones, sepal }: BloomHead, green: number): void {
  const shape = (v: number) => _petalWidth(v);
  part(
    (u, v) => v >= 0 && v <= 1 && Math.abs(u) <= shape(v),
    (u, v) => {
      const across = u / Math.max(0.01, shape(v));
      if (v < green + (Math.abs(across) < 0.4 ? 0.12 : 0)) return across < PETAL_LIT ? sepal.light : across < PETAL_SHADED ? sepal.mid : sepal.shadow;
      return across > 0 && across < 0.22 && v < 0.85 ? tones.shadow : _side(tones, across);
    },
  );
}

/** Lit from the upper left: -1 (light side) .. 1 (shaded side). */
function _side(tones: PetalTones, across: number): number {
  return across < PETAL_LIT ? tones.light : across < PETAL_SHADED ? tones.mid : tones.shadow;
}

/** Petal half width along it (0..1): a round foot, widest at `PETAL_WIDEST`, then closing in a slightly pointed tip. */
function _petalWidth(t: number): number {
  if (t < PETAL_WIDEST) return Math.sqrt(Math.max(0, 1 - (1 - t / PETAL_WIDEST) ** 2));
  return 1 - Math.min(1, (t - PETAL_WIDEST) / (1 - PETAL_WIDEST)) ** PETAL_TIP;
}

/** Leaf outline along it (0..1), as a share of its widest. */
function _leafWidth(t: number, shape: BasalLeafShape): number {
  if (shape === 'lyrate') return _lyrateWidth(t);
  if (t < BASAL_WIDEST) return BASAL_ROOT_WIDTH + (1 - BASAL_ROOT_WIDTH) * Math.sin((t / BASAL_WIDEST) * (Math.PI / 2));
  return 1 - ((t - BASAL_WIDEST) / (1 - BASAL_WIDEST)) ** 1.7;
}

/** Lyrate outline (radish): a bare stalk, then side lobes that grow toward the tip, ending in one large round lobe. */
function _lyrateWidth(t: number): number {
  if (t < LYRATE_STALK) return LYRATE_STALK_WIDTH;
  const centre = (1 + LYRATE_HEAD) / 2;
  const head = Math.sqrt(Math.max(0, 1 - ((t - centre) / (1 - centre)) ** 2));
  if (t >= centre) return head;
  const along = (t - LYRATE_STALK) / (LYRATE_HEAD - LYRATE_STALK);
  const lobe = 1 - LYRATE_CUT * Math.abs(Math.cos(along * LYRATE_LOBES * Math.PI));
  return Math.max(head, LYRATE_STALK_WIDTH, (0.35 + 0.4 * Math.min(1, along)) * lobe);
}

/**
 * Fills a band along a curve: each pixel looks up its nearest point of the curve, so there are no gaps. `tone` gets the
 * place across the band (-1 = the side facing the light .. 1) and the distance from its middle in px.
 */
function _band(layer: PixelCanvas, curve: Curve, half: (t: number) => number, tone: (across: number, offset: number) => number): void {
  const points = Array.from({ length: CURVE_STEPS + 1 }, (_, i) => _at(curve, i / CURVE_STEPS));
  const reach = Math.max(...points.map((_, i) => half(i / CURVE_STEPS))) + 1;
  const { width } = layer;
  const nearest = new Float32Array(width * layer.height).fill(Infinity);
  const along = new Float32Array(nearest.length);
  const offset = new Float32Array(nearest.length);
  // Each piece of the curve only looks at the pixels it could cover.
  for (let i = 0; i < CURVE_STEPS; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const squared = dx * dx + dy * dy || 1;
    const right = Math.min(width - 1, Math.ceil(Math.max(a.x, b.x) + reach));
    const bottom = Math.min(layer.height - 1, Math.ceil(Math.max(a.y, b.y) + reach));
    for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y) - reach)); y <= bottom; y++) {
      for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x) - reach)); x <= right; x++) {
        const s = Math.min(1, Math.max(0, ((x + 0.5 - a.x) * dx + (y + 0.5 - a.y) * dy) / squared));
        const offX = x + 0.5 - a.x - dx * s;
        const offY = y + 0.5 - a.y - dy * s;
        const distance = Math.sqrt(offX * offX + offY * offY);
        const index = y * width + x;
        if (distance >= nearest[index]) continue;
        nearest[index] = distance;
        along[index] = (i + s) / CURVE_STEPS;
        // The lit side is the one on the upper left of the band.
        offset[index] = offX * 0.8 + offY * 0.6 < 0 ? -distance : distance;
      }
    }
  }
  nearest.forEach((distance, index) => {
    const size = distance < Infinity ? half(along[index]) : 0;
    if (distance <= size) layer.set(index % width, Math.floor(index / width), tone(offset[index] / size, offset[index]));
  });
}

function _heading(degrees: number): Point {
  return { x: Math.sin(degrees * DEGREES), y: -Math.cos(degrees * DEGREES) };
}

function _at(c: Curve, t: number): Point {
  const a = (1 - t) * (1 - t);
  const b = 2 * (1 - t) * t;
  const d = t * t;
  return { x: a * c.from.x + b * c.control.x + d * c.tip.x, y: a * c.from.y + b * c.control.y + d * c.tip.y };
}

function _length(c: Curve): number {
  let length = 0;
  for (let i = 1; i <= CURVE_STEPS; i++) {
    const a = _at(c, (i - 1) / CURVE_STEPS);
    const b = _at(c, i / CURVE_STEPS);
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}

/** Copies every filled pixel of `top` over `base` (same size). */
function _over(base: PixelCanvas, top: PixelCanvas): void {
  for (let y = 0; y < top.height; y++) for (let x = 0; x < top.width; x++) if (top.filled(x, y)) base.set(x, y, top.get(x, y));
}
