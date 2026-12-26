import { ClimbingLeaf, ClimbingVisualDefinition, SupportMaterial, TreeStageState } from '@farming/index';
import { lerpColor } from '@core/graphics/color.func';
import { climbHeight, FruitShoot, supportFrame, SupportFrame, tieHeights, VineLeaf } from './climbing-geometry.func';
import { createSeededRandom, hashUnit } from '@core/graphics/seeded-random.func';
import { PixelCanvas } from '../pixel-canvas';
import { AUTUMN_LEAF_COLORS, BarkTones, barkTones, leafTones, PIXEL_LEAF_LIGHT, PIXEL_OUTLINE, stemTones, woodTones } from '../pixel-palette';
import { leafRoot, paintVineLeaf } from './vine-leaf-painter';

/**
 * Pixel-art model of a climbing plant: an upright support, the vine on it and its leaves. Leaf shapes are in
 * `vine-leaf-painter.ts`, fruit and flowers in `vine-fruit-painter.ts`, cactus stems in `cactus-painter.ts`. Functions
 * paint into a `PixelCanvas` of grid px (`k` grid px per logical px), standing on the ground and centred on the plot;
 * where posts, bars and leaves go comes from `util/climbing-geometry.func.ts`.
 */

interface Point {
  x: number;
  y: number;
}

const FULL_TURN = Math.PI * 2;
/** Salt of the hash that picks an autumn colour for each leaf. */
const AUTUMN_SALT = 11;

/** Ring tube thickness in logical px, ring height over its width (seen from above at a low angle). */
const SUPPORT_RING_THICK_PX = 2;
const SUPPORT_RING_FLATTEN = 0.3;
/** Bars and the side poles of a tripod are thinner than the post. */
const SUPPORT_BAR_WIDTH = 0.7;
const SUPPORT_MIN_BAR_PX = 2;
/** Tripod: how far above their joint the poles cross, over the height. */
const SUPPORT_JOINT = 0.06;
/** Arbor: how far down the post and out along the bar the braces reach, over half the bar. */
const SUPPORT_BRACE = 0.4;
/** Logical px between two bamboo joints, between wood grain breaks, and between cracks in concrete with their length. */
const BAMBOO_JOINT_PX = 9;
const WOOD_RUN_PX = 6;
const WOOD_GRAIN_CHANCE = 0.3;
const CRACK_SPACING_PX = 11;
const CRACK_LENGTH_PX = 5;
const CONCRETE_GRIT_CHANCE = 0.06;
/** Net: logical px between two strings. */
const SUPPORT_NET_PX = 6;
const SUPPORT_STRAW = 0xd9c27a;
const SUPPORT_STRAW_DARK = 0x8a6f3a;

const VINE_DEFAULT_PX = 2;
/** A vine that does not coil leans on the right of its post: how far out it stands and how far it sways, over half the post, and the length of one sway. */
const VINE_LEAN = 0.7;
const VINE_SWAY = 0.35;
const VINE_LEAN_PX = 22;
/** Swollen joints: logical px between them, and how much thicker they are (half width, grid px). */
const VINE_NODE_PX = 7;
const VINE_NODE_SWELL = 0.8;
/** Runners along the bars of a trellis or arbor: how far they wave, and the length of a wave. */
const VINE_RUNNER_WAVE_PX = 1.2;
const VINE_RUNNER_PX = 12;
/** Runners and fruit shoots are thinner than the vine. */
const VINE_RUNNER_WIDTH = 0.5;
/** Share of a lower bar the runner covers while the vine is still climbing. */
const VINE_RUNNER_YOUNG = 0.5;
const VINE_DRY = 0x8a7a62;
/** Woody vine: logical px between two strips of peeling bark, and the share of pale strips and dark cracks. */
const VINE_PEEL_PX = 3;
const VINE_PEEL_CHANCE = 0.2;
const VINE_CRACK_CHANCE = 0.2;

/** Tendril: reach and drop in logical px, number of turns and their radius. */
const TENDRIL_REACH_PX = 6;
const TENDRIL_TURNS = 2.5;
const TENDRIL_RADIUS_PX = 1.4;

const LEAF_DRY = 0x9a8350;
const LEAF_DRY_SHARE = 0.4;
const LEAF_YOUNG_LIGHT = 0.28;
/** Longest leaf stalk over the leaf length. */
const LEAF_STALK = 2;

/** Distance in logical px from the top of the support to the centre of its ring. */
export function ringDrop(visual: ClimbingVisualDefinition, unitPx: number): number {
  return Math.ceil(visual.support.ring.radius * unitPx * SUPPORT_RING_FLATTEN) + SUPPORT_RING_THICK_PX;
}

/** Paints the support on a canvas of `supportFrame` size: upright posts and, by kind, legs, bars, braces, a net or a ring. */
export function paintSupport(px: PixelCanvas, k: number, visual: ClimbingVisualDefinition, unitPx: number, seed: number): void {
  const { support } = visual;
  const frame = supportFrame(visual, unitPx);
  const tones = woodTones(support.color);
  const cx = px.width / 2;
  const barWidth = Math.max(SUPPORT_MIN_BAR_PX, Math.round(frame.postWidth * SUPPORT_BAR_WIDTH)) * k;
  const ground = px.height;
  const beam = (from: Point, to: Point, width: number, salt: number): PixelCanvas => {
    const layer = new PixelCanvas(px.width, px.height);
    _beam(layer, k, from, to, width, support.material, tones, seed + salt);
    layer.outline(PIXEL_OUTLINE, true);
    return layer;
  };
  /** Parts from front to back. */
  const parts: PixelCanvas[] = [];

  if (support.kind === 'post_ring') parts.push(_ring(px, k, visual, unitPx, 1));
  const ties = tieHeights(visual, unitPx);
  const posts = frame.posts.map((x, i) => beam({ x: cx + x * k, y: 0 }, { x: cx + x * k, y: ground }, frame.postWidth * k, i));
  posts.forEach((post, i) => {
    if (support.kind === 'pole' || support.kind === 'tripod') ties.forEach((h) => _tie(post, k, cx + frame.posts[i] * k, ground - h * k, frame.postWidth * k));
  });
  const bars = frame.bars.map((h, i) => {
    const y = ground - h * k;
    const bar = beam({ x: cx - frame.span * k - barWidth / 2, y }, { x: cx + frame.span * k + barWidth / 2, y }, barWidth, 10 + i);
    frame.posts.forEach((x) => _lashing(bar, k, cx + x * k, y, barWidth));
    return bar;
  });

  switch (support.kind) {
    case 'tripod': {
      const joint = px.height * SUPPORT_JOINT;
      const legs = [-1, 1].map((side) => {
        const lean = (frame.span * k) / (ground - joint);
        return beam({ x: cx - side * lean * joint, y: 0 }, { x: cx + side * frame.span * k, y: ground }, barWidth, 20 + side);
      });
      parts.push(...posts, ...legs);
      break;
    }
    case 'arbor': {
      const reach = frame.span * SUPPORT_BRACE * k;
      const y = ground - (frame.bars[frame.bars.length - 1] ?? 0) * k;
      const braces = [-1, 1].map((side) => beam({ x: cx, y: y + reach }, { x: cx + side * reach, y }, barWidth, 30 + side));
      parts.push(...bars, ...posts, ...braces);
      if (ties.length > 0) [...bars.slice(0, 1)].forEach((bar) => _barTies(bar, k, cx, ground - frame.bars[0] * k, frame.span * k, barWidth, ties.length));
      break;
    }
    default:
      parts.push(...bars, ...posts);
      if (support.net) parts.push(_net(px, k, frame, tones));
  }
  if (support.kind === 'post_ring') parts.push(_ring(px, k, visual, unitPx, -1));
  parts.forEach((part) => px.underlay(part));
}

/** A straight piece of the support, its texture running along it and its left or upper side lit. */
function _beam(layer: PixelCanvas, k: number, from: Point, to: Point, width: number, material: SupportMaterial, tones: BarkTones, seed: number): void {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const ux = (to.x - from.x) / length;
  const uy = (to.y - from.y) / length;
  const half = width / 2;
  // Across the beam, counted from the side that faces the upper left.
  const flip = uy * 0.6 - ux * 0.8 > 0 ? -1 : 1;
  const offset = hashUnit(seed, 1, 1) * BAMBOO_JOINT_PX * k;
  const knot = length * (0.35 + hashUnit(seed, 2, 2) * 0.3);
  const minX = Math.min(from.x, to.x) - half - 1;
  const maxX = Math.max(from.x, to.x) + half + 1;
  const minY = Math.min(from.y, to.y) - half - 1;
  const maxY = Math.max(from.y, to.y) + half + 1;
  for (let y = Math.max(0, Math.floor(minY)); y < Math.min(layer.height, maxY); y++) {
    for (let x = Math.max(0, Math.floor(minX)); x < Math.min(layer.width, maxX); x++) {
      const dx = x + 0.5 - from.x;
      const dy = y + 0.5 - from.y;
      const along = dx * ux + dy * uy;
      const across = (dy * ux - dx * uy) * flip;
      if (along < 0 || along > length || across < -half || across >= half) continue;
      const u = (across + half) / width;
      const plain = u < 0.32 ? tones.light : u < 0.7 ? tones.mid : tones.shadow;
      layer.set(x, y, _grain(material, tones, plain, { k, u, along, column: Math.floor(across + half), offset, knot, seed, x, y }));
    }
  }
  if (material === 'concrete') _cracks(layer, k, from, to, half, tones, seed);
}

function _grain(
  material: SupportMaterial,
  tones: BarkTones,
  plain: number,
  o: { k: number; u: number; along: number; column: number; offset: number; knot: number; seed: number; x: number; y: number },
): number {
  switch (material) {
    case 'bamboo': {
      // Each joint is a dark groove under a pale swollen rim.
      const d = Math.floor(o.along + o.offset) % Math.round(BAMBOO_JOINT_PX * o.k);
      return d === 0 ? tones.crevice : d <= o.k / 2 ? tones.pale : plain;
    }
    case 'wood': {
      if (Math.hypot(o.along - o.knot, (o.u - 0.45) * 6 * o.k) < 1.3 * o.k) return tones.crevice;
      const run = hashUnit(o.seed, o.column, Math.floor((o.along + hashUnit(o.seed, o.column, 9) * 20) / (WOOD_RUN_PX * o.k)));
      return run < WOOD_GRAIN_CHANCE && o.u > 0.15 ? tones.shadow : plain;
    }
    case 'concrete':
      return hashUnit(o.seed, o.x, o.y) < CONCRETE_GRIT_CHANCE ? (plain === tones.light ? tones.mid : tones.shadow) : plain;
    default:
      return o.u > 0.12 && o.u < 0.4 ? tones.pale : plain;
  }
}

function _cracks(layer: PixelCanvas, k: number, from: Point, to: Point, half: number, tones: BarkTones, seed: number): void {
  const rand = createSeededRandom(seed + 1);
  for (let y = Math.min(from.y, to.y) + CRACK_SPACING_PX * k; y < Math.max(from.y, to.y) - CRACK_LENGTH_PX * k; y += CRACK_SPACING_PX * k) {
    let x = Math.round((from.x + to.x) / 2 + (rand() - 0.5) * half);
    for (let d = 0; d < CRACK_LENGTH_PX * k; d++) {
      if (layer.filled(x, y + d)) layer.set(x, Math.round(y + d), tones.crevice);
      if (rand() < 0.4) x += rand() < 0.5 ? -1 : 1;
    }
  }
}

/** A straw ring round an upright post, a little wider than the post. */
function _tie(px: PixelCanvas, k: number, cx: number, y: number, width: number): void {
  const left = Math.round(cx - width / 2) - 1;
  for (let x = left; x < left + width + 2; x++) {
    for (let d = 0; d < k; d++) px.set(x, Math.round(y) + d, d === 0 && x < cx + width / 4 ? SUPPORT_STRAW : lerpColor(SUPPORT_STRAW, SUPPORT_STRAW_DARK, 0.6));
    px.set(x, Math.round(y) + k, SUPPORT_STRAW_DARK);
  }
}

/** Crossed rope where a bar meets a post. */
function _lashing(bar: PixelCanvas, k: number, cx: number, y: number, width: number): void {
  const half = Math.round(width / 2);
  for (let d = -half; d < half; d++) {
    for (let i = 0; i < k; i++) {
      bar.set(Math.round(cx + d + i - k / 2), Math.round(y + d), SUPPORT_STRAW);
      bar.set(Math.round(cx - d + i - k / 2), Math.round(y + d), SUPPORT_STRAW_DARK);
    }
  }
}

/** Straw loops along the top bar of an arbor. */
function _barTies(bar: PixelCanvas, k: number, cx: number, y: number, span: number, width: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const x = Math.round(cx + span * ((2 * (i + 0.5)) / count - 1));
    for (let d = -Math.round(width / 2); d < width / 2; d++) for (let t = 0; t < k; t++) bar.set(x + t, Math.round(y + d), t === 0 ? SUPPORT_STRAW : SUPPORT_STRAW_DARK);
  }
}

/** Sparse square net between the outer posts, from the top bar to the lowest one. */
function _net(px: PixelCanvas, k: number, frame: SupportFrame, tones: BarkTones): PixelCanvas {
  const net = new PixelCanvas(px.width, px.height);
  const step = SUPPORT_NET_PX * k;
  const left = Math.round(px.width / 2 - frame.span * k);
  const right = Math.round(px.width / 2 + frame.span * k);
  const top = px.height - frame.bars[0] * k;
  const bottom = px.height - frame.bars[frame.bars.length - 1] * k;
  const string = lerpColor(tones.light, 0xffffff, 0.35);
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const down = (x - left) % step === 0;
      const across = (y - top) % step === 0;
      if (down || across) net.set(x, y, down && across ? tones.shadow : string);
    }
  }
  return net;
}

/** The near (`side` 1) or far (-1) half of the ring at the post top; the far one carries the spoke. */
function _ring(px: PixelCanvas, k: number, visual: ClimbingVisualDefinition, unitPx: number, side: 1 | -1): PixelCanvas {
  const metal = woodTones(visual.support.ring.color);
  const layer = new PixelCanvas(px.width, px.height);
  const cx = px.width / 2;
  const cy = ringDrop(visual, unitPx) * k;
  const radius = visual.support.ring.radius * unitPx * k;
  const thick = SUPPORT_RING_THICK_PX * k;
  if (side < 0) layer.line(cx - radius, cy, cx + radius, cy, k, k, metal.shadow);
  const steps = Math.ceil(radius * Math.PI * 2);
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI;
    const x = Math.floor(cx + Math.cos(a) * (radius - 1));
    const y = Math.round(cy + side * Math.sin(a) * radius * SUPPORT_RING_FLATTEN - thick / 2);
    for (let d = 0; d <= thick; d++) layer.set(x, y + d, side < 0 ? metal.shadow : d <= thick / 3 ? metal.pale : Math.cos(a) < 0 ? metal.light : metal.mid);
  }
  layer.outline(PIXEL_OUTLINE);
  return layer;
}

export interface VinePoint extends Point {
  /** The vine passes behind the post here. */
  behind: boolean;
}

/** Width of the vine in logical px. */
export function vineThickness(visual: ClimbingVisualDefinition, unitPx: number): number {
  return visual.vine.thickness ?? Math.max(1, Math.min(VINE_DEFAULT_PX, Math.round(visual.trunk.width * unitPx)));
}

/**
 * Centre line of the vine from the ground up to `climb`, in logical px from the plot centre (`y` negative upwards), one
 * point per `step`. It winds `vine.coils` times round the whole post, or leans along it when there are no coils.
 */
export function vinePath(visual: ClimbingVisualDefinition, climb: number, unitPx: number, step = 0.25): VinePoint[] {
  const { coils, coilDirection } = visual.vine;
  const frame = supportFrame(visual, unitPx);
  const turn = coilDirection === 'ccw' ? 1 : -1;
  const reach = frame.postWidth / 2 + (coils > 0 ? vineThickness(visual, unitPx) / 4 : 0);
  return Array.from({ length: Math.floor(climb / step) + 1 }, (_, i) => {
    const h = i * step;
    if (coils === 0) return { x: frame.main + reach * (VINE_LEAN + Math.sin((h / VINE_LEAN_PX) * Math.PI) * VINE_SWAY), y: -h, behind: false };
    const a = (h / frame.height) * coils * FULL_TURN;
    return { x: frame.main + turn * Math.sin(a) * reach, y: -h, behind: Math.cos(a) < 0 };
  });
}

/**
 * The vine as it stands at a growth stage, on a canvas `climb` px tall centred on the plot: the part behind the post is
 * darker and hidden by it, joints are swollen, runners follow the bars once it has reached them, tendrils curl from the
 * joints, and the straw ties go round vine and post together. `dry` draws the dead vine.
 */
export function paintVine(px: PixelCanvas, k: number, visual: ClimbingVisualDefinition, stage: TreeStageState, unitPx: number, seed: number, dry = false): void {
  const frame = supportFrame(visual, unitPx);
  const climb = climbHeight(visual, stage, unitPx);
  const woody = visual.vine.woody === true;
  const tones = (woody ? barkTones : stemTones)(dry ? VINE_DRY : visual.trunk.color);
  const rim = lerpColor(tones.crevice, PIXEL_OUTLINE, 0.4);
  const cx = px.width / 2;
  const half = (vineThickness(visual, unitPx) * k) / 2;
  const postLeft = cx + (frame.main - frame.postWidth / 2) * k;
  const postRight = postLeft + frame.postWidth * k;

  const path = vinePath(visual, climb, unitPx);
  const front = new PixelCanvas(px.width, px.height);
  const back = new PixelCanvas(px.width, px.height);
  const stroke = (layer: PixelCanvas, p: Point, along: number, ramp: readonly number[], o: { upright: boolean; hidden?: boolean; width?: number }) => {
    const node = Math.abs(((along + VINE_NODE_PX / 2) % VINE_NODE_PX) - VINE_NODE_PX / 2) < 0.6 ? VINE_NODE_SWELL : 0;
    const r = half * (o.width ?? 1) + 1 + node;
    const at = { x: cx + p.x * k, y: px.height + p.y * k };
    for (let d = -r; d < r; d++) {
      const peel = woody && !o.hidden ? hashUnit(seed, Math.floor(along / VINE_PEEL_PX), Math.floor((d + r) / k)) : 1;
      const smooth = d < -r * 0.2 ? ramp[0] : d < r * 0.45 ? ramp[1] : ramp[2];
      const tone = peel < VINE_PEEL_CHANCE ? tones.pale : peel < VINE_PEEL_CHANCE + VINE_CRACK_CHANCE ? tones.crevice : smooth;
      const x = Math.round(o.upright ? at.x + d : at.x);
      if (!(o.hidden && x >= postLeft && x < postRight)) layer.set(x, Math.round(o.upright ? at.y - 0.5 : at.y + d), tone);
    }
  };
  const lit = [tones.light, tones.mid, tones.shadow];
  path.forEach((p) => stroke(p.behind ? back : front, p, -p.y, p.behind ? [tones.shadow, tones.shadow, tones.crevice] : lit, { upright: true, hidden: p.behind }));

  frame.bars
    .filter((h) => h <= climb)
    .forEach((h, i) => {
      const reach = stage === 'mature' ? 1 : VINE_RUNNER_YOUNG;
      const ends = frame.main === 0 ? [-frame.span * reach, frame.span * reach] : [frame.main, frame.main + (frame.span - frame.main) * reach];
      const phase = hashUnit(seed, i, 5) * FULL_TURN;
      for (let x = ends[0]; x <= ends[1]; x += 1 / k) {
        const y = Math.max(-climb + half / k + 1, -h + Math.sin((x / VINE_RUNNER_PX) * FULL_TURN + phase) * VINE_RUNNER_WAVE_PX * (frame.postWidth / 5));
        stroke(front, { x, y }, Math.abs(x), lit, { upright: false, width: VINE_RUNNER_WIDTH });
      }
    });

  front.outline(rim, true);
  back.outline(rim, true);
  _ties(front, k, visual, climb, unitPx);
  px.underlay(front);
  px.underlay(back);
  const tendrils = dry ? 0 : Math.round(visual.vine.tendrils * (climb / frame.height));
  for (let i = 0; i < tendrils; i++) {
    const p = path[Math.round(((i + 1) / (tendrils + 0.5)) * (path.length - 1))];
    _tendril(px, k, { x: cx + p.x * k, y: px.height + p.y * k }, i % 2 === 0 ? 1 : -1, visual.vine.tendrilColor, hashUnit(seed, i, 6));
  }
}

/** The straw ties of the post, again, over the vine they hold. */
function _ties(px: PixelCanvas, k: number, visual: ClimbingVisualDefinition, climb: number, unitPx: number): void {
  if (visual.support.kind !== 'pole') return;
  const frame = supportFrame(visual, unitPx);
  tieHeights(visual, unitPx)
    .filter((h) => h < climb - 1)
    .forEach((h) => _tie(px, k, px.width / 2 + frame.main * k, px.height - h * k, frame.postWidth * k));
}

/** A thread that runs out sideways and ends in a coiled spring. */
function _tendril(px: PixelCanvas, k: number, from: Point, side: number, color: number, noise: number): void {
  const reach = TENDRIL_REACH_PX * (0.85 + noise * 0.3) * k;
  const radius = TENDRIL_RADIUS_PX * k;
  const steps = Math.ceil(reach * 8);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const curl = Math.max(0, (t - 0.3) / 0.7);
    const a = curl * TENDRIL_TURNS * FULL_TURN;
    const x = Math.round(from.x + side * (reach * t + Math.sin(a) * radius * curl));
    const y = Math.round(from.y - reach * 0.35 * t + (1 - Math.cos(a)) * radius * curl);
    if (!px.filled(x, y)) px.set(x, y, color);
  }
}

/**
 * Paints `leaves` (see `vineLeaves`) into a foliage canvas whose plot centre on the ground is at `origin` (logical px
 * from the canvas centre and bottom). Leaves further up overlap the ones below; the back ones are a tone darker; each
 * hangs on a short stalk. `shoots` carry the fruit of a mature plant.
 */
export function paintVineLeaves(
  px: PixelCanvas,
  k: number,
  leaf: ClimbingLeaf,
  leaves: readonly VineLeaf[],
  o: { origin: Point; stem: number; shoots?: readonly FruitShoot[]; dry?: boolean; autumn?: boolean },
): void {
  if (leaf.shape === 'rib') return;
  const shape = leaf.shape;
  const normal = leafTones(o.dry ? LEAF_DRY : leaf.color);
  const young = leafTones(lerpColor(leaf.color, PIXEL_LEAF_LIGHT, LEAF_YOUNG_LIGHT));
  const turned = AUTUMN_LEAF_COLORS.map(leafTones);
  const stem = stemTones(o.dry ? VINE_DRY : o.stem);
  const at = (p: Point): Point => ({ x: px.width / 2 + (p.x + o.origin.x) * k, y: px.height + (p.y + o.origin.y) * k });
  (o.shoots ?? []).forEach((shoot) => _stalk(px, k, at(shoot.from), at(shoot.to), stem));
  const ordered = [...leaves].sort((a, b) => Number(b.back) - Number(a.back) || b.y - a.y);
  ordered.forEach((item) => {
    const look = { ...at(item), shape, size: item.size * k, angle: item.angle, lobes: leaf.lobes, serrated: leaf.serrated, veins: leaf.veins, back: item.back, curled: o.dry === true };
    const root = leafRoot(look);
    const from = at(item.from);
    const far = Math.hypot(from.x - root.x, from.y - root.y);
    const reach = Math.min(1, (item.size * k * LEAF_STALK) / Math.max(1, far));
    _stalk(px, k, root, { x: root.x + (from.x - root.x) * reach, y: root.y + (from.y - root.y) * reach }, stem);
    const living = item.young ? young : normal;
    // Picked from the leaf's place, so each leaf keeps its colour whenever the texture is drawn again.
    const autumn = turned[Math.floor(hashUnit(Math.round(item.x), Math.round(item.y), AUTUMN_SALT) * turned.length)];
    paintVineLeaf(px, k, o.dry ? normal : o.autumn ? autumn : living, look);
  });
}

function _stalk(px: PixelCanvas, k: number, from: Point, to: Point, stem: BarkTones): void {
  px.line(from.x, from.y + 1, to.x, to.y + 1, k > 1 ? 2 : 1, 1, stem.crevice);
  px.line(from.x, from.y, to.x, to.y, 1, 1, stem.mid);
}

/** The leaves a dead plant still carries: some 40 % of them, shrivelled and hanging straight down. */
export function witheredLeaves(leaves: readonly VineLeaf[]): VineLeaf[] {
  const keep = Math.max(1, Math.round(leaves.length * LEAF_DRY_SHARE));
  return Array.from({ length: keep }, (_, i) => leaves[Math.floor(((i + 0.5) * leaves.length) / keep)]).map((leaf) => ({
    ...leaf,
    x: leaf.from.x + (leaf.x - leaf.from.x) * 0.6,
    y: leaf.y + leaf.size * 0.2,
    size: leaf.size * 0.85,
    angle: Math.PI / 2 + (leaf.angle - Math.PI / 2) * 0.35,
    back: false,
    young: false,
  }));
}
