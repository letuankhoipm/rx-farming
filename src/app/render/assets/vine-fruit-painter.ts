import { FlowerShape, FruitPattern, FruitSling, Ripeness, TreeVisualDefinition, VINE_FRUIT_SHAPES } from '@farming/index';
import { lerpColor } from '../util/color.func';
import { hashUnit } from '../util/seeded-random.func';
import { dragonFruitSize, paintBloom, paintDragonFruit } from './cactus-painter';
import { gourdExtent, paintGourd } from './gourd-painter';
import { bunchExtent } from './herbaceous-painter';
import { PixelCanvas } from './pixel-canvas';
import { BarkTones, LeafTones, PIXEL_LEAF_SHADOW, PIXEL_OUTLINE } from './pixel-palette';

/**
 * Pixel-art fruit and flowers of climbing plants. Fruit hangs from the top edge of its canvas; long ones can be drawn
 * leaning: they are painted upright and every grid pixel of the result is mapped back, so edges stay crisp.
 */

type Fruit = NonNullable<TreeVisualDefinition['fruit']>;
type Size = { width: number; height: number };

const FULL_TURN = Math.PI * 2;
const DEFAULT_STALK_PX = 2;
/** A picked fruit keeps only a stub of its stalk. */
const FALLEN_STALK_PX = 1;
const FALLEN_TILT = 90;
const FRUIT_SHADOW = 0.34;
const FRUIT_LIGHT = 0.35;
const FRUIT_RIM = 0.68;
const FRUIT_GLINT = 0.85;

/** Melon width over its height, by skin. */
const MELON_ASPECT: Record<'stripes' | 'ribs' | 'netted' | 'plain', number> = { stripes: 1.2, ribs: 1.3, netted: 1, plain: 1.1 };
const MELON_STRIPES = 6;
const MELON_STRIPE_WAVE = 0.11;
const MELON_STRIPE_WAVE_PX = 1.5;
const MELON_RIBS = 7;
const MELON_NET_PX = 2;
/** Share of the net lines that shows at each ripeness. */
const MELON_NET_COVER: Record<Ripeness, number> = { unripe: 0.4, ripening: 0.7, ripe: 1 };
const MELON_NET = 0xf6ecc8;
/** Pale patch under a ripe striped melon. */
const MELON_GROUND_SPOT = 0xe8d878;

/** Sling: cord and cloth colours, the height of the knot over the fruit (part of the stalk), and what the cloth covers. */
const SLING_NET = 0xe6d28c;
const SLING_CLOTH = 0xe2d6b8;
const SLING_NET_PX = 3.5;
const SLING_CLOTH_FROM = 0.3;
const SLING_NET_FROM = -0.15;
const SLING_KNOT_PX = 2;

/** Cylinder: width over the fruit size, length over the width by skin, and how far its middle bows aside over the length. */
const CYLINDER_WIDTH = 0.4;
const CYLINDER_LENGTH: Record<'ribbed' | 'plain', number> = { ribbed: 5, plain: 3.5 };
const CYLINDER_BOW = 0.05;
const CYLINDER_BUMP_PX = 1.5;
const CYLINDER_NECK = 0.16;
const CYLINDER_NECK_COLOR = 0xe6dc82;
const CYLINDER_LIGHT = 0xf4ffc0;
const DRY_FLOWER = 0x7a5230;

/** Pod: width and length over the fruit size, the beak at its tip, bean swellings and wing frills (logical px apart). */
const POD_WIDTH = 0.28;
const POD_LENGTH = 1.45;
const POD_BEAK_PX = 2;
const POD_BEAN_PX = 3;
const POD_WING_PX = 1.5;
const POD_WING = 0xd8c070;

/** Grapes: width and height over the fruit size, berry radius over the width, and berries from the top row down. */
const CLUSTER_WIDTH = 1.2;
const CLUSTER_HEIGHT = 1.75;
const CLUSTER_BERRY = 0.135;
const CLUSTER_ROWS = [5, 4, 4, 3, 2, 1];

/** Calyx as [x, y] grid px from where the stalk meets the fruit: three sepals, the middle one hanging lowest. */
const CALYX: readonly [number, number][] = [
  [-2, 0],
  [-1, 0],
  [0, 0],
  [1, 0],
  [-3, 1],
  [-2, 1],
  [-1, 1],
  [0, 1],
  [1, 1],
  [2, 1],
  [-1, 2],
  [0, 2],
];
/** The bottom row of a round fruit spans this fraction of its width: a slightly flattened base. */
const ROUND_BASE = 0.72;
const ROUND_LIGHT = 0xffd0a0;
const PASSION_SPECK_CHANCE = 0.08;
const PASSION_WRINKLE_CHANCE = 0.1;

/** Shapes this module draws; `round` gets its calyx only on a climbing plant. */
export const isVineFruit = (shape: Fruit['shape'] | undefined): boolean => shape === 'round' || VINE_FRUIT_SHAPES.some((name) => name === shape);

/** Shapes drawn leaning for each slot `tilt`; the others ignore it. */
export const isTiltedVineFruit = (shape: Fruit['shape']): boolean => shape === 'pod' || shape === 'cylinder' || shape === 'gourd' || shape === 'cluster';

/** Texture size in logical px of a fruit of size `d`, stalk and sling included. */
export function vineFruitSize(fruit: Fruit, d: number, o: { tilt?: number; fallen?: boolean } = {}): Size {
  const stalk = o.fallen ? FALLEN_STALK_PX : (fruit.stalk ?? DEFAULT_STALK_PX);
  const tilt = o.fallen && isTiltedVineFruit(fruit.shape) ? FALLEN_TILT : isTiltedVineFruit(fruit.shape) ? (o.tilt ?? 0) : 0;
  if (fruit.shape === 'gourd') return gourdExtent(d, stalk, tilt);
  if (fruit.shape === 'dragon') return dragonFruitSize(d, stalk);
  const upright = _uprightSize(fruit, d, stalk, o.fallen === true);
  return tilt === 0 ? upright : bunchExtent(upright.width, upright.height, { tilt, bend: 0 });
}

/** Paints a fruit on a canvas of `vineFruitSize`. */
export function paintVineFruit(
  px: PixelCanvas,
  k: number,
  fruit: Fruit,
  color: number,
  d: number,
  o: { ripeness: Ripeness; stem: BarkTones; tilt?: number; fallen?: boolean },
): void {
  const fallen = o.fallen === true;
  const stalk = fallen ? FALLEN_STALK_PX : (fruit.stalk ?? DEFAULT_STALK_PX);
  const tilt = fallen ? FALLEN_TILT : (o.tilt ?? 0);
  switch (fruit.shape) {
    case 'gourd':
      return paintGourd(px, k, color, d, stalk, tilt);
    case 'dragon':
      return paintDragonFruit(px, k, color, stalk);
    case 'melon':
      return _melon(px, k, color, { top: fallen ? 0 : stalk * k, pattern: fruit.pattern, sling: fallen ? undefined : fruit.sling, ripeness: o.ripeness, stem: o.stem });
    case 'cylinder':
    case 'pod':
    case 'cluster': {
      const size = _uprightSize(fruit, d, stalk, fallen);
      const layers = { body: new PixelCanvas(size.width * k, size.height * k), stalk: new PixelCanvas(size.width * k, size.height * k) };
      if (fruit.shape === 'cylinder') _cylinder(layers, k, color, stalk * k, fruit.pattern, o);
      else if (fruit.shape === 'pod') _pod(layers, k, color, stalk * k, fruit.winged === true, o.stem);
      else _cluster(layers, k, color, stalk * k, o.stem);
      const turned = isTiltedVineFruit(fruit.shape) ? tilt : 0;
      const body = new PixelCanvas(px.width, px.height);
      const stem = new PixelCanvas(px.width, px.height);
      _turn(layers.body, body, turned);
      _turn(layers.stalk, stem, turned);
      // Berries carry their own contours.
      if (fruit.shape !== 'cluster') _rim(body, lerpColor(color, PIXEL_OUTLINE, FRUIT_RIM));
      px.underlay(body);
      px.underlay(stem);
      return;
    }
    default:
      return _round(px, k, color, { stem: o.stem, top: fallen ? 0 : stalk * k, calyx: !fallen, passion: fruit.shape === 'passion', ripe: o.ripeness === 'ripe' });
  }
}

function _uprightSize(fruit: Fruit, d: number, stalk: number, fallen: boolean): Size {
  switch (fruit.shape) {
    case 'melon': {
      const pattern = fruit.pattern === 'stripes' || fruit.pattern === 'ribs' || fruit.pattern === 'netted' ? fruit.pattern : 'plain';
      return { width: even(d * MELON_ASPECT[pattern]), height: d + (fallen ? 0 : stalk) };
    }
    case 'cylinder': {
      const body = Math.max(3, Math.round(d * CYLINDER_WIDTH));
      const length = Math.round(body * CYLINDER_LENGTH[fruit.pattern === 'ribbed' ? 'ribbed' : 'plain']);
      return { width: even(body + length * CYLINDER_BOW * 2 + 1), height: length + stalk };
    }
    case 'pod': {
      const body = Math.max(2, Math.round(d * POD_WIDTH));
      return { width: even(body + 2 + (fruit.winged ? 2 : 0)), height: Math.round(d * POD_LENGTH * (fruit.length ?? 1)) + stalk };
    }
    case 'cluster':
      return { width: even(d * CLUSTER_WIDTH), height: Math.round(d * CLUSTER_HEIGHT) + stalk };
    default:
      return { width: even(d), height: d + (fallen ? 0 : stalk) };
  }
}

/** Copies `from`, turned `tilt` degrees clockwise about its centre, onto the centre of `to`. */
function _turn(from: PixelCanvas, to: PixelCanvas, tilt: number): void {
  const a = (tilt * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  for (let y = 0; y < to.height; y++) {
    for (let x = 0; x < to.width; x++) {
      const dx = x + 0.5 - to.width / 2;
      const dy = y + 0.5 - to.height / 2;
      const color = from.get(Math.floor(dx * cos + dy * sin + from.width / 2), Math.floor(dy * cos - dx * sin + from.height / 2));
      if (color >= 0) to.set(x, y, color);
    }
  }
}

/** Contour round a thin fruit, in the empty pixels next to it, so it keeps its full width. */
function _rim(px: PixelCanvas, color: number): void {
  const edge: [number, number][] = [];
  for (let y = 0; y < px.height; y++) {
    for (let x = 0; x < px.width; x++) {
      if (!px.filled(x, y) && (px.filled(x - 1, y) || px.filled(x + 1, y) || px.filled(x, y - 1) || px.filled(x, y + 1))) edge.push([x, y]);
    }
  }
  edge.forEach(([x, y]) => px.set(x, y, color));
}

function _tones(color: number): { light: number; mid: number; shadow: number; glint: number } {
  return { light: lerpColor(color, 0xffffff, FRUIT_LIGHT), mid: color, shadow: lerpColor(color, PIXEL_OUTLINE, FRUIT_SHADOW), glint: lerpColor(color, 0xffffff, FRUIT_GLINT) };
}

function _stalkLine(px: PixelCanvas, k: number, cx: number, from: number, to: number, stem: BarkTones): void {
  for (let y = from; y < to; y++) for (let i = 0; i < k; i++) px.set(Math.floor(cx - k / 2) + i, y, i < k / 2 ? stem.mid : stem.crevice);
}

/** Round fruit on a slightly flat base under a three-pointed green calyx; `passion` fruit is speckled and wrinkles when ripe. */
function _round(px: PixelCanvas, k: number, color: number, o: { stem: BarkTones; top: number; calyx: boolean; passion: boolean; ripe: boolean }): void {
  const { width: w, height: h } = px;
  const ry = (h - o.top) / 2;
  const cx = w / 2;
  const cy = o.top + ry;
  const tones = _tones(color);
  const light = o.passion ? tones.light : lerpColor(color, ROUND_LIGHT, 0.4);
  const body = new PixelCanvas(w, h);
  body.fillEllipse(cx, cy, o.passion ? w / 2 - k / 4 : w / 2, ry, (nx, ny) => {
    const lit = -(nx * 0.6 + ny * 0.8);
    const base = lit < -0.35 ? tones.shadow : lit > 0.45 ? light : color;
    if (!o.passion) return base;
    const noise = hashUnit(7, Math.floor(nx * w), Math.floor(ny * h));
    if (noise < PASSION_SPECK_CHANCE) return tones.light;
    return o.ripe && noise > 1 - PASSION_WRINKLE_CHANCE ? tones.shadow : base;
  });
  if (!o.passion) for (let x = 0; x < w; x++) if (Math.abs(x + 0.5 - cx) < (w * ROUND_BASE) / 2) body.set(x, h - 1, tones.shadow);
  body.outline(lerpColor(color, PIXEL_OUTLINE, FRUIT_RIM));
  for (let i = 0; i < k; i++) body.set(Math.round(cx - w * 0.22) + i, Math.round(cy - ry * 0.35), 0xffffff);

  if (o.calyx) {
    const middle = Math.floor(cx);
    _stalkLine(px, k, middle, 0, o.top, o.stem);
    CALYX.forEach(([x, y]) => px.set(middle + x, o.top + y, x > 0 || y > 1 ? o.stem.crevice : o.stem.mid));
  }
  px.underlay(body);
}

/** Heavy round fruit with a striped, ribbed or netted skin, carried by a sling that is tied above it. */
function _melon(
  px: PixelCanvas,
  k: number,
  color: number,
  o: { top: number; pattern?: FruitPattern; sling?: FruitSling; ripeness: Ripeness; stem: BarkTones },
): void {
  const { width: w, height: h } = px;
  const rx = w / 2;
  const ry = (h - o.top) / 2;
  const cy = o.top + ry;
  const tones = _tones(color);
  const dark = lerpColor(color, PIXEL_LEAF_SHADOW, o.ripeness === 'ripe' ? 0.62 : 0.4);
  const body = new PixelCanvas(w, h);
  body.fillEllipse(rx, cy, rx, ry, (nx, ny) => {
    const lit = -(nx * 0.6 + ny * 0.8);
    const base = lit < -0.35 ? tones.shadow : lit > 0.45 ? tones.light : color;
    // Longitude on the fruit, -1..1: stripes and ribs run from stalk to base and crowd together at the sides.
    const across = Math.min(1, Math.max(-1, nx / Math.sqrt(Math.max(0.05, 1 - ny * ny))));
    const longitude = Math.asin(across) / (Math.PI / 2);
    switch (o.pattern) {
      case 'stripes': {
        if (o.ripeness === 'ripe' && ny > 0.62 && nx < 0.35 && nx > -0.5) return MELON_GROUND_SPOT;
        const wave = (Math.floor((ny * ry + h) / (MELON_STRIPE_WAVE_PX * k)) % 2 === 0 ? 1 : -1) * MELON_STRIPE_WAVE;
        return (((longitude + 1) / 2) * MELON_STRIPES + wave) % 1 < 0.45 ? dark : base;
      }
      case 'ribs': {
        const rib = ((((longitude + 1) / 2) * MELON_RIBS) % 1) * 2 - 1;
        return Math.abs(rib) > 0.72 ? lerpColor(color, PIXEL_OUTLINE, 0.42) : rib < -0.1 && lit > -0.2 ? tones.light : base;
      }
      case 'netted': {
        const x = Math.round(nx * rx);
        const y = Math.round(ny * ry);
        const gap = Math.round(MELON_NET_PX * k);
        const crossed = (((x + y) % gap) + gap) % gap === 0 || (((x - y) % gap) + gap) % gap === 0;
        return crossed && hashUnit(3, x, y) < MELON_NET_COVER[o.ripeness] * 0.8 ? lerpColor(base, MELON_NET, 0.6) : base;
      }
      default:
        return base;
    }
  });
  body.outline(lerpColor(color, PIXEL_OUTLINE, FRUIT_RIM));
  body.set(Math.round(rx - rx * 0.4), Math.round(cy - ry * 0.5), tones.glint);
  if (o.sling) paintSling(px, k, o.sling, { cx: rx, cy, rx, ry });
  _stalkLine(px, k, rx, o.sling ? SLING_KNOT_PX : 0, o.top + k, o.stem);
  px.underlay(body);
}

/** A net or a cloth under a heavy fruit (an ellipse), its cords meeting in a knot at the top edge of the canvas. */
export function paintSling(px: PixelCanvas, k: number, sling: FruitSling, fruit: { cx: number; cy: number; rx: number; ry: number }): void {
  const { cx, cy, rx, ry } = fruit;
  const cloth = sling === 'cloth';
  const color = cloth ? SLING_CLOTH : SLING_NET;
  const dark = lerpColor(color, PIXEL_OUTLINE, cloth ? 0.3 : 0.35);
  const from = cloth ? SLING_CLOTH_FROM : SLING_NET_FROM;
  const gap = Math.max(2, Math.round(SLING_NET_PX * k));
  for (let y = Math.floor(cy + from * ry); y < px.height; y++) {
    for (let x = 0; x < px.width; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny > 1) continue;
      // The cloth sags: its upper edge is lowest in the middle.
      if (cloth) {
        const edge = from + 0.25 * (1 - nx * nx);
        if (ny < edge) continue;
        const inner = ((nx * 1.05) ** 2 + (ny * 1.08) ** 2) <= 1;
        px.set(x, y, !inner ? dark : ny < edge + 0.12 || nx > 0.45 ? lerpColor(color, dark, 0.5) : color);
      } else {
        const bow = Math.round(nx * nx * k * 1.5);
        if ((y - bow - Math.floor(cy)) % gap === 0 || Math.round(x - cx) % gap === 0) px.set(x, y, nx + ny > 0.5 ? dark : color);
      }
    }
  }
  const cordY = cy + from * ry;
  const cordX = rx * Math.sqrt(1 - from * from) - 1;
  const cords = cloth ? [-1, 1] : [-1, -0.4, 0.4, 1];
  cords.forEach((side) => px.line(cx - 0.5, 0, cx - 0.5 + side * cordX, side % 1 === 0 ? cordY : cy - ry * 0.5, 1, 1, side > 0 ? dark : color));
  for (let y = 0; y < SLING_KNOT_PX; y++) for (let x = -1; x <= 0; x++) px.set(Math.floor(cx) + x, y, x < 0 ? color : dark);
}

interface Layers {
  body: PixelCanvas;
  stalk: PixelCanvas;
}

/** Long fruit with round ends, bowed a little: warty (cucumber) or with dark ridges from end to end (luffa), the dry flower at its foot. */
function _cylinder(layers: Layers, k: number, color: number, top: number, pattern: FruitPattern | undefined, o: { ripeness: Ripeness; stem: BarkTones }): void {
  const { width: w, height: h } = layers.body;
  const length = h - top - 1;
  const bow = length * CYLINDER_BOW;
  const half = (w - 2) / 2 - bow;
  const tones = _tones(color);
  const light = lerpColor(color, CYLINDER_LIGHT, 0.42);
  const pale = lerpColor(color, CYLINDER_LIGHT, 0.75);
  const ribbed = pattern === 'ribbed';
  const gap = Math.max(2, Math.round(CYLINDER_BUMP_PX * k));
  for (let y = 0; y < length; y++) {
    const t = (y + 0.5) / length;
    const shift = bow * (4 * t * (1 - t) * 2 - 1);
    const end = Math.min(y + 0.5, length - y - 0.5) / half;
    // A luffa swells toward its foot.
    const swell = ribbed ? 0.82 + 0.18 * t : 1;
    const reach = half * swell * (end >= 1 ? 1 : Math.sqrt(1 - (1 - end) ** 2));
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5 - w / 2 - shift) / half;
      if (Math.abs(u) * half > reach) continue;
      let tone = u < -0.1 ? light : u < 0.5 ? color : tones.shadow;
      if (ribbed) {
        const ridge = Math.floor((u + 1) * half) % Math.max(2, k);
        tone = ridge === 1 ? lerpColor(color, PIXEL_OUTLINE, 0.48) : u < 0.2 ? light : color;
      } else if (pattern === 'bumps' && y % gap === 0 && (Math.floor((u + 1) * half) + (y / gap) * 2) % 4 === 1) {
        tone = pale;
      }
      if (!ribbed && o.ripeness === 'ripe' && t < CYLINDER_NECK) tone = lerpColor(tone, CYLINDER_NECK_COLOR, 0.6);
      if (length - y <= k) tone = DRY_FLOWER;
      layers.body.set(x, top + y, tone);
    }
  }
  _stalkLine(layers.stalk, k, w / 2 - bow, 0, top + k, o.stem);
}

/** Slim bean pod with a beak, swelling over its beans; `winged` pods have a frill of pale teeth down both edges. */
function _pod(layers: Layers, k: number, color: number, top: number, winged: boolean, stem: BarkTones): void {
  const { width: w, height: h } = layers.body;
  const length = h - top - 1;
  const half = w / 2 - k * (winged ? 2 : 1);
  const tones = _tones(color);
  const wing = lerpColor(tones.light, POD_WING, 0.45);
  for (let y = 0; y < length; y++) {
    const beak = Math.min(1, (length - y) / (POD_BEAK_PX * k));
    const start = Math.min(1, (y + 1) / k);
    const bean = Math.sin((y / (POD_BEAN_PX * k)) * Math.PI * 2);
    const shift = Math.sin((y / length) * Math.PI) * k * 0.5;
    const reach = Math.max(0.5, half * Math.min(start, beak)) + (bean > 0.6 && beak === 1 ? 0.5 : 0);
    const frill = winged && beak === 1 && start === 1 ? (Math.floor(y / (POD_WING_PX * k)) % 2 === 0 ? k : k / 2) : 0;
    for (let x = 0; x < w; x++) {
      const u = x + 0.5 - w / 2 + shift - k * 0.25;
      if (Math.abs(u) > reach + frill) continue;
      const onWing = Math.abs(u) > reach;
      const tone = onWing ? (u < 0 ? wing : lerpColor(wing, tones.shadow, 0.5)) : u < -reach * 0.3 ? tones.light : u < reach * 0.4 ? color : tones.shadow;
      layers.body.set(x, top + y, winged && !onWing && Math.abs(u) < 0.5 ? tones.shadow : tone);
    }
  }
  _stalkLine(layers.stalk, k, w / 2, 0, top + k, stem);
}

/** Cone of round berries, fewer in each row down, the upper rows behind the lower ones; a side twig on the stalk. */
function _cluster(layers: Layers, k: number, color: number, top: number, stem: BarkTones): void {
  const { width: w, height: h } = layers.body;
  const tones = _tones(color);
  const rim = lerpColor(color, PIXEL_OUTLINE, FRUIT_RIM);
  const r = w * CLUSTER_BERRY;
  const widest = CLUSTER_ROWS[0];
  const stepX = (w - 2 * r) / (widest - 1);
  const stepY = (h - top - 2 * r) / (CLUSTER_ROWS.length - 1);
  CLUSTER_ROWS.forEach((berries, row) => {
    for (let i = 0; i < berries; i++) {
      const cx = w / 2 + (i - (berries - 1) / 2) * stepX + (row % 2 === 1 && berries === widest - 1 ? 0 : (hashUnit(5, row, i) - 0.5) * k * 0.5);
      const cy = top + r + row * stepY;
      const berry = row * 2 > CLUSTER_ROWS.length || i < berries / 2 ? color : lerpColor(color, tones.shadow, 0.5);
      layers.body.fillEllipse(cx, cy, r, r, rim);
      layers.body.fillEllipse(cx, cy, r - 1, r - 1, (nx, ny) => (nx + ny > 0.7 ? tones.shadow : nx + ny < -0.7 ? tones.light : berry));
      layers.body.set(Math.floor(cx - r * 0.35), Math.floor(cy - r * 0.35), tones.glint);
    }
  });
  _stalkLine(layers.stalk, k, w / 2, 0, top + k * 2, stem);
  layers.stalk.line(w / 2, top / 2, w / 2 + 2.5 * k, top / 2 + k, 1, 1, stem.mid);
}

/** Small flowers as patterns stretched over the canvas: `p` petal, `l` lit petal, `d` shaded petal, `c` heart, `g` green. */
const FLOWER_ROWS: Record<'star' | 'pea' | 'cluster', readonly string[]> = {
  star: ['..p..', '.plp.', 'plclp', '.ppp.', '.p.p.'],
  pea: ['.ppp.', 'plppd', 'pldpd', '.lcd.', '.lgd.', '..g..'],
  cluster: ['..l..p', 'l.gp..', '.pg.lp', 'l.gp..', '.lgg.p', '..p.l.'],
};

/** Paints a flower over its whole (square) canvas. */
export function paintVineFlower(px: PixelCanvas, k: number, shape: FlowerShape, color: number, leaves: LeafTones): void {
  switch (shape) {
    case 'bloom':
      return paintBloom(px, k, color);
    case 'trumpet':
      return _trumpet(px, color);
    case 'corona':
      return _corona(px, color, leaves);
    default: {
      const rows = FLOWER_ROWS[shape];
      const tones: Readonly<Record<string, number>> = {
        p: lerpColor(color, PIXEL_OUTLINE, 0.1),
        l: lerpColor(color, 0xffffff, 0.35),
        d: lerpColor(color, PIXEL_OUTLINE, 0.32),
        c: lerpColor(color, 0x8a5a10, 0.6),
        g: leaves.mid,
      };
      for (let y = 0; y < px.height; y++) {
        for (let x = 0; x < px.width; x++) {
          const row = rows[Math.floor((y * rows.length) / px.height)];
          const tone = tones[row[Math.floor((x * row.length) / px.width)]];
          if (tone !== undefined) px.set(x, y, tone);
        }
      }
    }
  }
}

/** Open trumpet seen from the front: five broad petals round a darker throat. */
function _trumpet(px: PixelCanvas, color: number): void {
  const c = px.width / 2;
  const dark = lerpColor(color, PIXEL_OUTLINE, 0.22);
  for (let y = 0; y < px.height; y++) {
    for (let x = 0; x < px.width; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const d = Math.hypot(dx, dy) / c;
      if (d > 0.8 + 0.2 * Math.cos(5 * (Math.atan2(dy, dx) + Math.PI / 2))) continue;
      px.set(x, y, d < 0.28 ? lerpColor(color, 0xb05a10, 0.6) : dx + dy > c * 0.3 ? dark : lerpColor(color, 0xffffff, dx + dy < -c * 0.4 ? 0.35 : 0));
    }
  }
  px.outline(lerpColor(color, PIXEL_LEAF_SHADOW, 0.6));
}

/** Passion flower: white petals, a ring of threads in `color` barred with white, and a green and yellow heart. */
function _corona(px: PixelCanvas, color: number, leaves: LeafTones): void {
  const c = px.width / 2;
  const petal = lerpColor(color, 0xffffff, 0.85);
  for (let y = 0; y < px.height; y++) {
    for (let x = 0; x < px.width; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const d = Math.hypot(dx, dy) / c;
      const a = Math.atan2(dy, dx);
      if (d > 0.86 + 0.14 * Math.cos(10 * a)) continue;
      const thread = Math.floor(((a + Math.PI) / FULL_TURN) * 20) % 2 === 0;
      px.set(x, y, d < 0.16 ? 0xf2cf4a : d < 0.32 ? leaves.light : d < 0.68 ? (thread ? color : lerpColor(color, PIXEL_OUTLINE, 0.4)) : dx + dy > c * 0.5 ? lerpColor(petal, color, 0.4) : petal);
    }
  }
  px.outline(lerpColor(color, PIXEL_OUTLINE, 0.5));
}

function even(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}
