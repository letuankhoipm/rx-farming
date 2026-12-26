import { ClimbingLeaf } from '@farming/index';
import { lerpColor } from '@core/graphics/color.func';
import { hashUnit } from '@core/graphics/seeded-random.func';
import { PixelCanvas } from '../pixel-canvas';
import { BarkTones, LeafTones, PIXEL_OUTLINE } from '../pixel-palette';

/**
 * Pixel-art parts of a climbing cactus (dragon fruit): stems clinging to the post, three-edged stems hanging over its
 * ring, scaled fruit and the large night flower. The post and ring are drawn by `vine-painter.ts`.
 */

interface Point {
  x: number;
  y: number;
}

/** Stems clinging to the post: sideways position of each over the post width, and the bends and roots along them. */
const CLIMBER_OFFSETS = [-0.3, 0.32];
const CLIMBER_WOBBLE_PX = 0.8;
const CLIMBER_WAVE_PX = 15;
const CLIMBER_ROOT_PX = 6;
const ROOT_COLOR = 0x8a6a42;

/** Width of a hanging stem in logical px on a full-size crown; narrower crowns thin it, down to the minimum. */
const RIB_WIDTH_PX = 5;
const RIB_MIN_WIDTH_PX = 3;
const RIB_FULL_CROWN_PX = 60;
/** Scalloped edge: logical px from one notch (with its spine) to the next, and how deep it cuts into the half-width. */
const RIB_NOTCH_PX = 4;
const RIB_NOTCH_DEPTH = 0.3;
/** A joint between two segments pinches the stem to this fraction of its width over this many logical px. */
const RIB_JOINT_WIDTH = 0.55;
const RIB_JOINT_PX = 1.6;
const RIB_TIP_PX = 3;
const RIB_SPINE = 0x6b4423;
const RIB_RIM = 0.5;
/** How far out (over the way to the tip) and how high (logical px above its start) a stem arches before it falls. */
const RIB_REACH = 0.95;
const RIB_ARCH_PX = 7;
const RIB_SAMPLE = 0.35;

/**
 * Where the fruitless stems end, as fractions of the crown (-1..1 across, 0..1 down). They stay off the middle, so the
 * ring that carries them shows, and the later ones (which may pass in front of the fruit) keep to the outside.
 */
const SPARE_TIPS: readonly Point[] = [
  { x: 0.97, y: 0.58 },
  { x: -0.82, y: 0.46 },
  { x: 0.84, y: 0.44 },
  { x: -0.98, y: 0.54 },
  { x: -0.95, y: 0.74 },
  { x: 0.98, y: 0.8 },
];

/** Dragon fruit: body width over its height; how far scales stick out sideways and the tuft below the tip, in logical px. */
const DRAGON_WIDTH = 0.8;
const SCALE_FLARE_PX = 2;
const TUFT_PX = 3;
/** Scales as [position across the body (-1..1), position down it (0..1)], alternating sides; those at the edge flare out. */
const DRAGON_SCALES: readonly [number, number][] = [
  [0.05, 0.3],
  [-0.95, 0.3],
  [0.97, 0.42],
  [-0.35, 0.62],
  [-0.98, 0.6],
  [0.9, 0.7],
];
/** Scale length and width over the body height; its green tip starts this far along it. */
const SCALE_LENGTH = 0.32;
const SCALE_WIDTH = 0.2;
const SCALE_TIP_FROM = 0.35;
const SCALE_GREEN = 0x7cbf45;
const DRAGON_STALK = 0x4f7f3a;

const BLOOM_PETALS = 8;
const BLOOM_HEART = 0xf2cf4a;
const BLOOM_SEPAL = 0x5f7f3a;

/** Stems climbing the post from the ground to the top of the canvas, held by short brown aerial roots; a seedling has one. */
export function paintClimbers(px: PixelCanvas, k: number, bark: BarkTones, o: { post: number; thickness: number; count: number; seed: number }): void {
  const half = Math.max(1, (o.thickness * k) / 2);
  CLIMBER_OFFSETS.slice(0, o.count).forEach((offset, i) => {
    const phase = hashUnit(o.seed, i, 0) * Math.PI * 2;
    const layer = new PixelCanvas(px.width, px.height);
    for (let y = 0; y < px.height; y++) {
      const cx = px.width / 2 + offset * o.post * k + Math.sin((y / (CLIMBER_WAVE_PX * k)) * Math.PI + phase) * CLIMBER_WOBBLE_PX * k;
      const left = Math.round(cx - half);
      const right = Math.round(cx + half);
      for (let x = left; x < right; x++) {
        const u = (x - left + 0.5) / (right - left);
        layer.set(x, y, u < 0.4 ? bark.light : u < 0.65 ? bark.mid : bark.shadow);
      }
    }
    layer.outline(lerpColor(bark.crevice, PIXEL_OUTLINE, 0.4), true);
    const roots = new PixelCanvas(px.width, px.height);
    for (let y = (3 + i * 3) * k; y < px.height; y += CLIMBER_ROOT_PX * k) {
      const cx = Math.round(px.width / 2 + offset * o.post * k);
      roots.line(cx - half - 2 * k, y + k, cx + half + 2 * k, y - k, 1, 1, ROOT_COLOR);
    }
    px.underlay(layer);
    px.underlay(roots);
  });
}

/** One hanging stem: where it ends (-1..1 across the crown, 0..1 down it) and whether it passes in front of the fruit. */
export interface RibStem extends Point {
  front: boolean;
}

/**
 * Stems of a crown of `count`: the first ones end where fruit hangs (`fruitTips`), so fruit always sits on a stem, the
 * rest fill the umbrella. The last `frontRatio` of them pass in front of the fruit.
 */
export function ribStems(leaf: Pick<ClimbingLeaf, 'frontRatio'>, count: number, fruitTips: readonly Point[]): RibStem[] {
  const tips = Array.from({ length: count }, (_, i) => fruitTips[i] ?? SPARE_TIPS[(i - fruitTips.length) % SPARE_TIPS.length]);
  const front = Math.min(Math.round(count * leaf.frontRatio), Math.max(0, count - fruitTips.length));
  return tips.map(({ x, y }, i) => ({ x, y, front: i >= count - front }));
}

/**
 * Cactus stems hanging over the support like an umbrella: each leaves the post top, arches outward and falls to its
 * tip. A stem is a chain of joints, each with `leaf.lobes` faces from lit to dark, scalloped edges and a brown spine in
 * every notch. Stems ending lower hang in front of the others.
 */
export function paintRibs(
  px: PixelCanvas,
  k: number,
  tones: LeafTones,
  stems: readonly RibStem[],
  o: { leaf: ClimbingLeaf; unitPx: number; seed: number; limp?: boolean },
): void {
  const width = Math.max(RIB_MIN_WIDTH_PX, Math.min(RIB_WIDTH_PX, (RIB_WIDTH_PX * px.width) / k / RIB_FULL_CROWN_PX)) * (o.limp ? 0.8 : 1);
  const half = (width * k) / 2 + 1;
  const cx = px.width / 2;
  const startY = half + (px.height / k > RIB_FULL_CROWN_PX / 2 ? RIB_ARCH_PX / 2 : 1) * k;
  const reach = px.width / 2 - half - 1;
  const ordered = stems.map((stem, index) => ({ stem, index })).sort((a, b) => b.stem.y - a.stem.y);

  ordered.forEach(({ stem, index }, rank) => {
    const tip = { x: cx + stem.x * reach, y: Math.min(px.height - 1, stem.y * px.height) };
    const curve = {
      from: { x: cx + Math.sign(stem.x) * half * 0.8, y: startY },
      control: { x: cx + (tip.x - cx) * RIB_REACH, y: startY - RIB_ARCH_PX * k * Math.abs(stem.x) },
      tip,
    };
    const back = rank >= Math.ceil(stems.length * 0.6);
    const layer = new PixelCanvas(px.width, px.height);
    _paintRib(layer, k, curve, half, back ? [tones.mid, tones.dark, tones.deep] : [tones.light, tones.mid, tones.dark], { ...o, phase: hashUnit(o.seed, index, 1) });
    px.underlay(layer);
  });
}

function _paintRib(
  layer: PixelCanvas,
  k: number,
  curve: { from: Point; control: Point; tip: Point },
  half: number,
  ramp: readonly number[],
  o: { leaf: ClimbingLeaf; unitPx: number; phase: number },
): void {
  const { leaf } = o;
  const points = _walk(curve, RIB_SAMPLE);
  const length = points.length * RIB_SAMPLE;
  const joints = Math.max(1, Math.round(length / (leaf.size * o.unitPx * k)));
  const joint = length / joints;
  const notch = RIB_NOTCH_PX * k;
  const spines: Point[] = [];
  let lastNotch = -1;

  points.forEach((p, i) => {
    const s = i * RIB_SAMPLE;
    const index = Math.min(joints - 1, Math.floor(s / joint));
    // Which edge is lit is decided once per joint, so the faces run straight along it.
    const middle = points[Math.min(points.length - 1, Math.round(((index + 0.5) * joint) / RIB_SAMPLE))];
    const lit = middle.nx * 0.6 + middle.ny * 0.8 < 0 ? 1 : -1;
    const fromJoint = Math.min(index > 0 ? s - index * joint : Infinity, index < joints - 1 ? (index + 1) * joint - s : Infinity);
    const pinch = Math.min(1, RIB_JOINT_WIDTH + (1 - RIB_JOINT_WIDTH) * (fromJoint / (RIB_JOINT_PX * k)));
    const tip = Math.sqrt(Math.min(1, (length - s) / (RIB_TIP_PX * k)));
    // Scallops: widest between two notches. At one texel per px they would only be noise.
    const wave = s / notch + o.phase;
    const scallop = leaf.serrated && k > 1 ? 1 - RIB_NOTCH_DEPTH * (1 - Math.abs(Math.sin(wave * Math.PI))) ** 2 : 1;
    const r = half * pinch * tip * scallop;
    for (let d = -r; d <= r; d += RIB_SAMPLE) {
      const u = (1 - (d / half) * lit) / 2;
      const face = Math.min(leaf.lobes - 1, Math.max(0, Math.floor(u * leaf.lobes)));
      const tone = ramp[leaf.lobes === 1 ? 1 : Math.round((face * (ramp.length - 1)) / (leaf.lobes - 1))];
      layer.set(Math.floor(p.x + p.nx * d), Math.floor(p.y + p.ny * d), leaf.veins && Math.abs(d) < 0.5 ? ramp[0] : tone);
    }
    if (Math.floor(wave) !== lastNotch) {
      lastNotch = Math.floor(wave);
      const edge = (lastNotch % 2 ? 1 : -1) * Math.max(0, r - 1.5);
      if (s > half) spines.push({ x: Math.floor(p.x + p.nx * edge), y: Math.floor(p.y + p.ny * edge) });
    }
  });
  layer.outline(lerpColor(ramp[2], PIXEL_OUTLINE, RIB_RIM));
  spines.forEach((p) => layer.filled(p.x, p.y) && layer.set(p.x, p.y, RIB_SPINE));
}

/** Points every `step` px along a quadratic curve, each with its unit normal. */
function _walk(c: { from: Point; control: Point; tip: Point }, step: number): (Point & { nx: number; ny: number })[] {
  const at = (t: number) => ({
    x: (1 - t) ** 2 * c.from.x + 2 * (1 - t) * t * c.control.x + t ** 2 * c.tip.x,
    y: (1 - t) ** 2 * c.from.y + 2 * (1 - t) * t * c.control.y + t ** 2 * c.tip.y,
  });
  const points: (Point & { nx: number; ny: number })[] = [];
  let t = 0;
  while (t <= 1) {
    const dx = 2 * (1 - t) * (c.control.x - c.from.x) + 2 * t * (c.tip.x - c.control.x);
    const dy = 2 * (1 - t) * (c.control.y - c.from.y) + 2 * t * (c.tip.y - c.control.y);
    const speed = Math.max(1, Math.hypot(dx, dy));
    points.push({ ...at(t), nx: -dy / speed, ny: dx / speed });
    t += step / speed;
  }
  return points;
}

/** Dragon fruit texture size in logical px for a body `d` tall hanging on a `stalk` px long stalk. */
export function dragonFruitSize(d: number, stalk: number): { width: number; height: number } {
  return { width: Math.round((d * DRAGON_WIDTH) / 2) * 2 + SCALE_FLARE_PX * 2, height: d + stalk + TUFT_PX };
}

/**
 * Dragon fruit hanging tip down: an oval body in three tones of `color`, pointed scales peeling off alternate sides and
 * a tuft of them at the tip. Each scale is a pale shade of the fruit at its root and runs to a green point.
 */
export function paintDragonFruit(px: PixelCanvas, k: number, color: number, stalk: number): void {
  const { width: w, height: h } = px;
  const cx = w / 2;
  const top = stalk * k + 1;
  const bottom = h - TUFT_PX * k;
  const ry = (bottom - top) / 2;
  const rx = w / 2 - SCALE_FLARE_PX * k;
  const cy = top + ry;
  const light = lerpColor(color, 0xffffff, 0.35);
  const shadow = lerpColor(color, PIXEL_OUTLINE, 0.35);
  const greenDark = lerpColor(SCALE_GREEN, PIXEL_OUTLINE, 0.35);

  px.fillEllipse(cx, cy, rx, ry, (nx, ny) => {
    const lit = -(nx * 0.75 + ny * 0.6);
    return lit > 0.45 ? light : lit < -0.35 ? shadow : color;
  });
  px.set(Math.round(cx - rx * 0.45), Math.round(cy - ry * 0.5), lerpColor(color, 0xffffff, 0.8));

  const half = Math.max(1, ry * SCALE_WIDTH);
  const long = ry * 2 * SCALE_LENGTH;
  const scale = (root: Point, tip: Point) => {
    const green = root.x > cx ? greenDark : SCALE_GREEN;
    // Its shadow falls just below, so a scale lying on the body stands off it.
    _spike(px, { x: root.x, y: root.y + 1 }, { x: tip.x, y: Math.min(h - 2, tip.y + 1) }, half, () => shadow);
    _spike(px, root, tip, half, (t) => (t > SCALE_TIP_FROM ? green : light));
  };
  DRAGON_SCALES.forEach(([across, down]) => {
    const y = top + ry * 2 * down;
    const edge = rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2));
    const x = cx + across * (edge - half * 0.5);
    scale({ x, y }, { x: Math.min(w - 2, Math.max(1, x + across ** 3 * SCALE_FLARE_PX * k * 1.2)), y: y + long });
  });
  [-1, 1, 0].forEach((side) => scale({ x: cx + side * rx * 0.4, y: bottom - ry * 0.3 }, { x: cx + side * rx * 0.75, y: h - 2 - (side === 0 ? 0 : k) }));

  _contour(px, lerpColor(color, PIXEL_OUTLINE, 0.7));
  const stem = new PixelCanvas(w, h);
  stem.line(cx, 0, cx, top + k, k, k, DRAGON_STALK);
  px.underlay(stem);
}

/** Large open flower: pointed petals round a yellow heart, every other one a shorter, shaded one behind. Fills the (square) canvas. */
export function paintBloom(px: PixelCanvas, k: number, color: number): void {
  const c = px.width / 2;
  const petal = (i: number, reach: number, tone: number) => {
    const angle = ((i - 0.5) / BLOOM_PETALS) * Math.PI * 2;
    _spike(px, { x: c, y: c }, { x: c + Math.cos(angle) * reach, y: c + Math.sin(angle) * reach }, 1.6 * k, () => tone);
  };
  for (let i = 0; i < BLOOM_PETALS; i += 2) petal(i, c - 1.5, lerpColor(color, BLOOM_SEPAL, 0.35));
  for (let i = 1; i < BLOOM_PETALS; i += 2) petal(i, c - 1.5, color);
  px.fillEllipse(c, c, k, k, BLOOM_HEART);
  _contour(px, lerpColor(BLOOM_SEPAL, PIXEL_OUTLINE, 0.4));
}

/** Solid triangle from a base `half` wide on each side of `root` to a point at `tip`; `tone` colours it along its length. */
function _spike(px: PixelCanvas, root: Point, tip: Point, half: number, tone: (t: number) => number): void {
  const length = Math.max(1, Math.hypot(tip.x - root.x, tip.y - root.y));
  const ux = (tip.x - root.x) / length;
  const uy = (tip.y - root.y) / length;
  const reach = Math.ceil(length + half);
  for (let y = Math.floor(root.y - reach); y <= root.y + reach; y++) {
    for (let x = Math.floor(root.x - reach); x <= root.x + reach; x++) {
      const dx = x + 0.5 - root.x;
      const dy = y + 0.5 - root.y;
      const t = (dx * ux + dy * uy) / length;
      if (t >= 0 && t <= 1 && Math.abs(dx * uy - dy * ux) <= Math.max(0.5, half * (1 - t))) px.set(x, y, tone(t));
    }
  }
}

/** Contour drawn round the shape instead of into it, so points one pixel wide keep their colour; needs a free pixel of margin. */
function _contour(px: PixelCanvas, color: number): void {
  const rim: Point[] = [];
  for (let y = 0; y < px.height; y++) {
    for (let x = 0; x < px.width; x++) {
      if (!px.filled(x, y) && (px.filled(x - 1, y) || px.filled(x + 1, y) || px.filled(x, y - 1) || px.filled(x, y + 1))) rim.push({ x, y });
    }
  }
  rim.forEach((p) => px.set(p.x, p.y, color));
}
