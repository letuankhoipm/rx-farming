import { FLOOD_JOINTS, FloodJoint, floodJointRipples, MASK_EAST, MASK_NORTH, MASK_SOUTH, MASK_WEST } from './autotile.func';
import { lerpColor } from '@core/graphics/color.func';
import { ViewMode } from '../core/projection.func';
import { createSeededRandom, hashUnit } from '@core/graphics/seeded-random.func';
import { PixelCanvas } from './pixel-canvas';
import { BarkTones, barkTones, GRASS_BLADE_TONES, leafTones, PIXEL_OUTLINE } from './pixel-palette';

/**
 * Pixel art of the ground: grass, tilled soil, decor and the field's front edge. Tiles are painted as they appear on
 * screen (a diamond in the isometric view), never skewed afterwards, so their texels are the same upright squares as
 * the trees'. Positions inside a tile are `u` / `v` in 0..1 along the grid's x / y.
 */
export interface TileFrame {
  mode: ViewMode;
  /** Logical px per tile. */
  size: number;
  squash: number;
}

/** Transparent margin around a tile, in logical px: room for blades that stick out of its back edges. */
const TILE_MARGIN = 4;
/** How far a tile paints past its own edges (logical px), so neighbours never show a seam at fractional zoom. */
const TILE_BLEED = 0.5;

export const GRASS_BASE = 0x64ad3e;
const SNOW_SHADE = 0x9db4cf;
const SNOW_LIGHT = 0xffffff;
const GRASS_PATCHES = 7;
const GRASS_DARK_BELOW = 0.32;
const GRASS_LIGHT_ABOVE = 0.7;
/** How far the lawn's patches go toward the leaf ramp's dark / light tones; low, so trees stand out against it. */
const GRASS_CONTRAST = 0.26;
const GRASS_DITHER = 0.3;
const GRASS_BLADE_TUFTS = 34;
const GRASS_SEED = 4211;

const SOIL_BASE = 0x7d4f2c;
const WET_TINT = 0x1c2036;
const WET_AMOUNT = 0.5;
/** Wet ridges reflect less warm light than dry ones. */
const WET_LIGHT = 0.4;
const WET_GLINT = 0x7f9cc0;
const WET_GLINT_CHANCE = 0.12;
const SOIL_SEED = 977;
const FURROWS = 5;
const FURROW_WOBBLE = 0.2;
const SOIL_DITHER = 0.16;
const SOIL_CLODS = 16;
/** Ragged outline of a soil bed: smallest inset from the tile edge and its extra noise, in logical px. */
const BED_INSET = 1;
const BED_RAGGED = 2.5;
const BED_CORNER = 9;
const BED_RIM = 1;
const BED_BANK = 2.5;
const EDGE_STEPS = 12;
const EDGE_BLADES = 9;

/** Snow lying on a bed: sunlit tops, the snow itself and the shade under each drift's front edge. */
const BED_SNOW_LIGHT = 0xffffff;
const BED_SNOW_MID = 0xe8eff7;
const BED_SNOW_SHADE = 0xb4c6db;
const BED_SNOW_SEED = 2203;
/** Patches of snow across a bed (whole, so they run on into the next plot), and how much the snow keeps to the furrows. */
const BED_SNOW_PATCHES = 3;
const BED_SNOW_FURROW = 0.6;
const BED_SNOW_DITHER = 0.18;

/** Paddy water, from the deep middle to the sunlit crests. */
const WATER_DEEP = 0x2c6a86;
const WATER_MID = 0x3a86a2;
const WATER_LIGHT = 0x5aaabc;
const WATER_GLINT = 0xd6f3f2;
const WATER_SHORE = 0x3b2f2c;
const WATER_SEED = 1511;
const POOL_CORNER = 14;
const POOL_RAGGED = 2.5;
/** Width of the shaded (back) or lit (front) strip along the shore, in logical px. */
const POOL_EDGE = 1;
/** Waves along a tile's side (whole, so they run on into the next plot), how far noise bends them, and how high a crest is lit. */
const WATER_WAVES = 1;
const WATER_BEND = 2.6;
const WATER_PATCHES = 4;
const WATER_CREST = 0.82;
const WATER_TROUGH = -0.35;
/** Rings spreading from the plant's foot: how many at once and how far they reach (logical px) before they fade. */
const WATER_RINGS = 2;
const WATER_RING_REACH = 20;
/** Rings where rain hits the water: how far they spread (logical px) and the part of the loop they take. */
const RAIN_RING_REACH = 6;
const RAIN_RING_LIFE = 0.45;
const WATER_GLINTS = 13;
const WATER_GLINT_LENGTH = 8;
/** How far from the bank's middle a joint between two pools may paint, as a part of the tile: past the pools' round corners. */
const JOINT_REACH = 0.3;

/**
 * The paving of the paths between blocks and of the forecourt of the house: one look for both. Slabs of travertine in
 * four shades, joints of the stone's dark edge colour with a darker crack down the middle, a lit back rim and a shaded
 * front rim on each slab (logical px), and a little of the lawn growing in the joints.
 */
export const PAVING = {
  stones: [0xcbbf9f, 0xc0b391, 0xd5cbae, 0xb8ab8a] as readonly number[],
  joint: 0x9d9276,
  crack: lerpColor(0x9d9276, PIXEL_OUTLINE, 0.35),
  jointHalf: 1.2,
  rim: 1.6,
  moss: 0.35,
} as const;
const PATH_SEED = 6151;
/** Rows of slabs in a tile (each variant picks one of these counts), and slabs in a row (from..to). */
const PATH_ROWS = [2, 3];
const PATH_SLABS_MIN = 1;
const PATH_SLABS_MAX = 3;
/** Shortest slab and thinnest row, as a part of the tile; joints of two rows that touch stay this far apart. */
const PATH_SLAB_MIN = 0.22;
const PATH_ROW_MIN = 0.26;
const PATH_STAGGER = 0.12;
/** Share of slab texels with a dark or a light grain. */
const PATH_GRAIN_DARK = 0.1;
const PATH_GRAIN_LIGHT = 0.06;

/** Height of the earth bank under the field's front edges, in logical px. */
export const BANK_HEIGHT = 12;
const BANK_TURF = 3;

const FLOWER_COLORS = [0xe8556d, 0xf2cf4a, 0xf1ead8];
const FLOWER_HEART = 0xd98a2b;
export const DECOR_WIDTH = 14;
export const DECOR_HEIGHT = 14;

/** Colours of the lawn in one season. */
export interface LawnTones {
  dark: number;
  mid: number;
  light: number;
  /** Root and tip of the short blades. */
  root: number;
  tip: number;
}

/** Tones of a lawn, or of the snow lying on it. */
export function lawnTones(base: number = GRASS_BASE, snow = false): LawnTones {
  if (snow) {
    return { dark: lerpColor(base, SNOW_SHADE, 0.22), mid: base, light: lerpColor(base, SNOW_LIGHT, 0.7), root: lerpColor(base, SNOW_SHADE, 0.45), tip: SNOW_LIGHT };
  }
  const leaves = leafTones(base);
  return { dark: lerpColor(leaves.mid, leaves.dark, GRASS_CONTRAST * 1.4), mid: leaves.mid, light: lerpColor(leaves.mid, leaves.light, GRASS_CONTRAST), root: leaves.dark, tip: leaves.light };
}

/** Logical texture size of one ground tile; the tile is centred in it. */
export function tileTextureSize({ mode, size, squash }: TileFrame): { width: number; height: number } {
  const margin = TILE_MARGIN * 2;
  return mode === 'isometric' ? { width: size * 2 + margin, height: Math.ceil(size * squash) * 2 + margin } : { width: size + margin, height: size + margin };
}

/** Lawn tile: soft patches of three leaf tones with short blades. Patches match at the borders of every variant. */
export function paintGrassTile(px: PixelCanvas, k: number, frame: TileFrame, variant: number, { dark, mid, light, root: bladeRoot, tip }: LawnTones = lawnTones()): void {
  // Lattice points on the tile border come from a shared seed so that any two variants join smoothly.
  const lattice = (i: number, j: number) => {
    const border = i % GRASS_PATCHES === 0 || j % GRASS_PATCHES === 0;
    return hashUnit(GRASS_SEED + (border ? 0 : variant + 1), i % GRASS_PATCHES, j % GRASS_PATCHES);
  };
  forEachTileTexel(px, k, frame, (x, y, u, v) => {
    const value = patchNoise(wrap(u) * GRASS_PATCHES, wrap(v) * GRASS_PATCHES, lattice) + (hashUnit(GRASS_SEED + variant, x, y, 1) - 0.5) * GRASS_DITHER;
    px.set(x, y, value < GRASS_DARK_BELOW ? dark : value > GRASS_LIGHT_ABOVE ? light : mid);
  });

  const rand = createSeededRandom(GRASS_SEED + variant);
  for (let i = 0; i < GRASS_BLADE_TUFTS; i++) {
    const root = toTexel(px, k, frame, rand(), rand());
    const blades = 2 + Math.floor(rand() * 2);
    for (let b = 0; b < blades; b++) {
      const middle = b === 1;
      blade(px, root.x + (b - 1) * k, root.y, Math.round((1.5 + rand() * (middle ? 2 : 1)) * k), b - 1, bladeRoot, middle ? tip : light);
    }
  }
}

/** A slab of a path tile: a rectangle along the grid, `u0..u1` x `v0..v1` in 0..1 of the tile, and its stone. */
export interface PathSlab {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  stone: number;
}

/**
 * The slabs of path variant `variant`: squared rectangles in rows across the tile, like cut flagstones. They cover the
 * tile with no gap or overlap, and the joints of two rows that touch never line up (running bond).
 */
export function pathSlabs(variant: number): PathSlab[] {
  const rand = createSeededRandom(PATH_SEED + variant);
  const between = (min: number, max: number) => min + rand() * (max - min);
  const rows = PATH_ROWS[Math.floor(rand() * PATH_ROWS.length)];
  const edges = cuts(rows, PATH_ROW_MIN, between);
  const slabs: PathSlab[] = [];
  let above: number[] = [];
  for (let r = 0; r < rows; r++) {
    const count = PATH_SLABS_MIN + Math.floor(rand() * (PATH_SLABS_MAX - PATH_SLABS_MIN + 1));
    let joints = cuts(count, PATH_SLAB_MIN, between);
    // A joint right under one of the row above would run on through both rows: move this row's joints away from it.
    for (let tries = 0; tries < 8 && joints.slice(1, -1).some((j) => above.some((a) => Math.abs(a - j) < PATH_STAGGER)); tries++) joints = cuts(count, PATH_SLAB_MIN, between);
    for (let i = 0; i < count; i++) slabs.push({ u0: joints[i], v0: edges[r], u1: joints[i + 1], v1: edges[r + 1], stone: PAVING.stones[Math.floor(rand() * PAVING.stones.length)] });
    above = joints.slice(1, -1);
  }
  return slabs;
}

/** `0`, then `parts - 1` cuts in order, then `1`: no part shorter than `min`. */
function cuts(parts: number, min: number, between: (min: number, max: number) => number): number[] {
  const marks = [0];
  for (let i = 1; i < parts; i++) {
    const left = parts - i;
    marks.push(between(marks[i - 1] + min, 1 - left * min));
  }
  marks.push(1);
  return marks;
}

/**
 * A tile of the paved path between blocks: squared slabs of split stone laid in staggered rows, each lit along its back
 * edges and shaded along its front ones, set in earth with a little of the lawn (`moss`) in the joints. The tile's own
 * edges are joints, so the slabs of two tiles never run into each other.
 */
export function paintPathTile(px: PixelCanvas, k: number, frame: TileFrame, variant: number, moss: number = GRASS_BASE): void {
  const slabs = pathSlabs(variant).map((slab) => ({ ...slab, tones: barkTones(slab.stone) }));
  const clamp = (t: number) => Math.min(Math.max(t, 0), 1 - Number.EPSILON);

  forEachTileTexel(px, k, frame, (x, y, u, v) => {
    const cu = clamp(u);
    const cv = clamp(v);
    const slab = slabs.find((s) => cu >= s.u0 && cu < s.u1 && cv >= s.v0 && cv < s.v1) ?? slabs[0];
    const back = Math.min(u - slab.u0, v - slab.v0) * frame.size;
    const front = Math.min(slab.u1 - u, slab.v1 - v) * frame.size;
    const inside = Math.min(back, front);
    if (inside < PAVING.jointHalf) {
      const grain = hashUnit(PATH_SEED + variant, x, y, 2);
      px.set(x, y, grain < PAVING.moss ? moss : inside < PAVING.jointHalf / 2 ? PAVING.crack : PAVING.joint);
      return;
    }
    if (inside < PAVING.jointHalf + PAVING.rim) {
      px.set(x, y, back <= front ? slab.tones.light : slab.tones.shadow);
      return;
    }
    const grain = hashUnit(PATH_SEED + variant, x, y, 3);
    px.set(x, y, grain < PATH_GRAIN_DARK ? slab.tones.shadow : grain > 1 - PATH_GRAIN_LIGHT ? slab.tones.light : slab.tones.mid);
  });
}

/**
 * Tilled bed for an autotile `mask` (a set bit = soil continues on that side). Open sides get a ragged, outlined bank;
 * grass overlaps the front ones. `wet` paints the same bed in the colours of watered soil; `blades` are the root, middle and tip of
 * the grass around it.
 */
export function paintSoilTile(px: PixelCanvas, k: number, frame: TileFrame, mask: number, wet: boolean, blades: readonly number[] = GRASS_BLADE_TONES): void {
  const tones = barkTones(wet ? lerpColor(SOIL_BASE, WET_TINT, WET_AMOUNT) : SOIL_BASE);
  if (wet) tones.light = lerpColor(tones.mid, tones.light, WET_LIGHT);

  forEachTileTexel(px, k, frame, (x, y, u, v) => {
    const { depth, front } = bedInset(u, v, frame.size, mask);
    if (depth < 0) return;
    if (depth < BED_RIM) px.set(x, y, lerpColor(tones.crevice, PIXEL_OUTLINE, front ? 0.5 : 0.2));
    else if (depth < BED_RIM + BED_BANK) px.set(x, y, front ? tones.shadow : tones.light);
    else px.set(x, y, furrowTone(u, v, x, y, tones, wet));
  });

  const rand = createSeededRandom(SOIL_SEED);
  for (let i = 0; i < SOIL_CLODS; i++) {
    const u = 0.05 + rand() * 0.9;
    const v = 0.05 + rand() * 0.9;
    const radius = (0.8 + rand() * 0.9) * k;
    if (bedInset(u, v, frame.size, mask).depth < BED_RIM + BED_BANK + 1) continue;
    const { x, y } = toTexel(px, k, frame, u, v);
    px.fillEllipse(x, y + 1, radius + 0.5, radius * 0.75, tones.crevice);
    px.fillEllipse(x, y, radius, radius * 0.7, (nx, ny) => (nx + ny * 1.4 < -0.3 ? (i % 5 === 0 ? tones.pale : tones.light) : tones.mid));
  }

  // Lawn blades rooted just outside the front sides, overlapping the bank.
  const fringe = (edge: number, root: (t: number) => [number, number]) => {
    for (let i = 0; i < EDGE_BLADES; i++) {
      const t = (i + 0.15 + rand() * 0.7) / EDGE_BLADES;
      const tall = Math.round((2 + rand() * 2) * k);
      const lean = rand() < 0.5 ? -1 : 1;
      if (mask & edge) continue;
      const { x, y } = toTexel(px, k, frame, ...root(t));
      blade(px, x, y, tall, lean, blades[0], blades[2]);
      blade(px, x + k * lean, y, Math.max(2, tall - k), -lean, blades[0], blades[1]);
    }
  };
  fringe(MASK_SOUTH, (t) => [t, 1 - BED_INSET / frame.size]);
  fringe(MASK_EAST, (t) => [1 - BED_INSET / frame.size, t]);
}

/**
 * Snow lying on a tilled bed for an autotile `mask`: exactly `cover` (0..1) of the inside of the bed, in patches that
 * settle in the furrows first. Every texel snowed on at a lower cover is also snowed on at a higher one, so more snow
 * only adds to what lies there.
 */
export function paintSoilSnow(px: PixelCanvas, k: number, frame: TileFrame, mask: number, cover: number): void {
  const lattice = (i: number, j: number) => hashUnit(BED_SNOW_SEED, i % BED_SNOW_PATCHES, j % BED_SNOW_PATCHES);
  const texels: { x: number; y: number; depth: number }[] = [];
  forEachTileTexel(px, k, frame, (x, y, u, v) => {
    if (bedInset(u, v, frame.size, mask).depth < BED_RIM) return;
    const row = wrap(v * FURROWS + (wave(wrap(u), SOIL_SEED + 1) - 0.5) * FURROW_WOBBLE);
    // 1 at the bottom of a furrow, 0 on top of a ridge.
    const furrow = 1 - Math.min(Math.abs(row - 0.09), 1 - Math.abs(row - 0.09)) * 2;
    const patch = patchNoise(wrap(u) * BED_SNOW_PATCHES, wrap(v) * BED_SNOW_PATCHES, lattice);
    const dither = hashUnit(BED_SNOW_SEED, Math.floor(x / k), Math.floor(y / k), 1);
    texels.push({ x, y, depth: patch * (1 - BED_SNOW_FURROW) + furrow * BED_SNOW_FURROW + (dither - 0.5) * BED_SNOW_DITHER });
  });
  const count = Math.round(texels.length * Math.min(1, Math.max(0, cover)));
  if (!count) return;
  texels.sort((a, b) => b.depth - a.depth);
  const snow = new Set(texels.slice(0, count).map(({ x, y }) => y * px.width + x));
  const at = (x: number, y: number) => snow.has(y * px.width + x);
  for (const { x, y } of texels.slice(0, count)) {
    const tone = !at(x, y + k) ? BED_SNOW_SHADE : !at(x, y - k) || !at(x - k, y) ? BED_SNOW_LIGHT : BED_SNOW_MID;
    px.set(x, y, tone);
  }
}

/**
 * Water standing on a flooded plot: exactly `cover` of the tile's area, in the middle of the bed, so a mud bank stays
 * around it. A smaller pool is the same shape scaled down. `t` (0..1) is the moment in a seamless loop of drifting waves, glints and rings round the plant's foot. With `rain` the rings spread
 * from that many raindrops all over the water instead.
 */
export function paintFloodTile(px: PixelCanvas, k: number, frame: TileFrame, cover: number, t: number, rain = 0): void {
  const side = Math.sqrt(cover);
  const water = poolTexels(px, k, frame, cover);
  if (!water.length) return;
  const shore = water[water.length - 1].inset;
  const drops = Array.from({ length: rain }, (_, i) => ({
    u: 0.5 + (hashUnit(WATER_SEED, i, 1) - 0.5) * side * 0.9,
    v: 0.5 + (hashUnit(WATER_SEED, i, 2) - 0.5) * side * 0.9,
    age: wrap(t + i / rain) / RAIN_RING_LIFE,
  }));

  for (const { x, y, u, v, inset } of water) {
    const depth = inset - shore;
    const front = u + v > 1;
    if (depth < POOL_EDGE) {
      px.set(x, y, front ? WATER_LIGHT : WATER_SHORE);
      continue;
    }
    const ring = rain
      ? drops.some((drop) => drop.age < 1 && Math.abs(Math.hypot(u - drop.u, v - drop.v) * frame.size - drop.age * RAIN_RING_REACH) < 0.9 * (1 - drop.age * 0.5))
      : ringAt(Math.hypot(u - 0.5, v - 0.5) * frame.size, t);
    px.set(x, y, ring ? WATER_LIGHT : waterTone(u, v, t));
  }

  // Glints: short level dashes that open, drift a little and close again, each in its own time.
  const inside = new Set(water.filter(({ inset }) => inset - shore > POOL_EDGE * 2).map(({ x, y }) => y * px.width + x));
  const rand = createSeededRandom(WATER_SEED);
  for (let i = 0; i < WATER_GLINTS * side; i++) {
    const root = toTexel(px, k, frame, 0.5 + (rand() - 0.5) * side * 0.84, 0.5 + (rand() - 0.5) * side * 0.84);
    const open = Math.sin(Math.PI * 2 * (t + rand()));
    const half = Math.round((open * WATER_GLINT_LENGTH * (0.6 + rand() * 0.4) * k) / 2);
    const drift = Math.round(open * k);
    for (let dx = -half; dx <= half; dx++) {
      if (inside.has(root.y * px.width + root.x + dx + drift)) px.set(root.x + dx + drift, root.y, Math.abs(dx) > half * 0.6 ? WATER_LIGHT : WATER_GLINT);
    }
  }
}

/** The contour of `poolInset` that leaves `cover` of the tile inside it, in logical px. */
export function floodShore(frame: TileFrame, cover: number): number {
  const water = poolTexels(tileTextureSize(frame), 1, frame, cover);
  return water.length ? water[water.length - 1].inset : 0;
}

/** Logical texture size of a joint between flooded plots; its centre is at `FLOOD_JOINTS`. */
export function floodJointSize({ mode, size, squash }: TileFrame, joint: FloodJoint): { width: number; height: number } {
  const du = (joint === 'south' || joint === 'south_shore' ? 0.5 : JOINT_REACH) * size;
  const dv = (joint === 'east' || joint === 'east_shore' ? 0.5 : JOINT_REACH) * size;
  const even = (half: number) => Math.ceil(half) * 2;
  return mode === 'isometric' ? { width: even(du + dv), height: even((du + dv) * squash) } : { width: even(du), height: even(dv) };
}

/** The pools a joint connects: their `cover`, its `floodShore`, and the opacity at which they are shown. */
export interface JoinedPools {
  cover: number;
  shore: number;
  alpha: number;
}

/**
 * The water that makes one pool of flooded plots: it fills the bank between them up to their own water, with the waves
 * of `paintFloodTile` at the same moment running through. `east` and `south` stop short of the bank's ends, where other
 * banks may meet it, and their `_shore` draws the line there; `corner` fills that gap once all four banks are under water.
 * Joints hide the pools' shore lines, so they are opaque, in the colours that the pools have over wet soil.
 */
export function paintFloodJoint(px: PixelCanvas, k: number, frame: TileFrame, { cover, shore, alpha }: JoinedPools, joint: FloodJoint, t: number): void {
  const soil = barkTones(lerpColor(SOIL_BASE, WET_TINT, WET_AMOUNT));
  const overSoil = (color: number) => lerpColor(lerpColor(soil.mid, soil.shadow, 0.5), color, alpha);
  const side = Math.sqrt(cover);
  const edge = POOL_EDGE / frame.size;
  // Along the straight part of a shore everything farther in than this is water.
  const gap = (1 - side) / 2 + (shore + POOL_RAGGED * side) / frame.size + edge;
  forEachTexel(px, k, frame, FLOOD_JOINTS[joint], (x, y, u, v) => {
    if (insetInPool(wrap(u), wrap(v), side, frame.size) - shore >= POOL_EDGE * 2) return;
    if (joint === 'corner') {
      const du = Math.abs(u - 1);
      const dv = Math.abs(v - 1);
      // The hole between the four sides, with the shore lines they end in.
      if (Math.max(du, dv) <= JOINT_REACH && Math.min(du, dv) < gap + edge) px.set(x, y, overSoil(waterTone(u, v, t)));
      return;
    }
    const east = joint === 'east' || joint === 'east_shore';
    const along = east ? v : u;
    const across = Math.abs((east ? u : v) - 1);
    if (across > JOINT_REACH || along < gap || along > 1 - gap) return;
    const back = along < gap + edge;
    const front = along > 1 - gap - edge;
    if (floodJointRipples(joint)) {
      if (!back && !front) px.set(x, y, overSoil(waterTone(u, v, t)));
    } else if (back || front) {
      px.set(x, y, overSoil(back ? WATER_SHORE : WATER_LIGHT));
    }
  });
}

/** Earth bank below one tile of the field's front edge: `left` faces the light, the right one is in shade. Isometric only. */
export function paintBank(px: PixelCanvas, k: number, frame: TileFrame, left: boolean, lawn: LawnTones = lawnTones()): void {
  const soil = barkTones(SOIL_BASE);
  for (let x = 0; x < px.width; x++) {
    const t = (x + 0.5) / px.width;
    const top = Math.floor((left ? t : 1 - t) * frame.size * frame.squash * k);
    const turf = (BANK_TURF + (wave(t, SOIL_SEED + 5) - 0.5) * 4) * k;
    const strata = (0.45 + (wave(t, SOIL_SEED + 6) - 0.5) * 0.3) * BANK_HEIGHT * k + turf * 0.5;
    const bottom = BANK_HEIGHT * k - 1;
    for (let d = 0; d <= bottom; d++) {
      const grain = hashUnit(SOIL_SEED, Math.floor(x / 3), d, 7) > 0.82;
      let color: number;
      if (d > bottom - k) color = PIXEL_OUTLINE;
      else if (d < turf) color = left && d < turf - k ? lawn.mid : lawn.root;
      else if (d < turf + k) color = soil.crevice;
      else if (d < strata) color = left ? (grain ? soil.light : soil.mid) : grain ? soil.mid : soil.shadow;
      else color = left ? (grain ? soil.mid : soil.shadow) : grain ? soil.shadow : soil.crevice;
      px.set(x, top + d, color);
    }
  }
}

/** Outlined clump of tall grass standing on the bottom row. */
export function paintTuft(px: PixelCanvas, k: number, variant: number, base: number = GRASS_BASE): void {
  const leaves = leafTones(base);
  const rand = createSeededRandom(GRASS_SEED + 50 + variant);
  const count = 6 + (variant % 3);
  const floor = px.height - 2;
  for (let i = 0; i < count; i++) {
    const side = (i / (count - 1)) * 2 - 1;
    const tall = (1 - Math.abs(side) * 0.45) * (px.height - 3) * (0.75 + rand() * 0.25);
    const x = px.width / 2 + side * px.width * 0.2;
    const tip = x + side * px.width * 0.16;
    const bend = { x: (x + tip) / 2 - side, y: floor - tall * 0.6 };
    px.line(x, floor, bend.x, bend.y, k, k, i % 2 ? leaves.mid : leaves.dark);
    px.line(bend.x, bend.y, tip, floor - tall, k, 1, i % 2 ? leaves.light : leaves.mid);
  }
  outlineAround(px, leaves.deep);
}

/** Two small outlined flowers on stems, lit from the upper left like the fruit. */
export function paintFlower(px: PixelCanvas, k: number, variant: number): void {
  const leaves = leafTones(GRASS_BASE);
  const petal = FLOWER_COLORS[variant % FLOWER_COLORS.length];
  const petalLight = lerpColor(petal, 0xffffff, 0.4);
  const petalShadow = lerpColor(petal, PIXEL_OUTLINE, 0.3);
  const { width: w, height: h } = px;
  const floor = h - 2;
  const heads = variant % 2 === 0 ? [[0.34, 0.42], [0.68, 0.28]] : [[0.3, 0.3], [0.66, 0.48]];
  heads.forEach(([hx, hy]) => px.line(w * 0.5, floor, w * hx, h * hy, k, k, leaves.dark));
  px.line(w * 0.5, floor, w * 0.22, floor - 2.5 * k, k, 1, leaves.mid);
  px.line(w * 0.5, floor, w * 0.8, floor - 2 * k, k, 1, leaves.light);
  heads.forEach(([hx, hy]) => {
    const x = Math.round(w * hx);
    const y = Math.round(h * hy);
    px.fillEllipse(x, y, 2.2 * k, 2.2 * k, (nx, ny) => (nx + ny > 0.55 ? petalShadow : nx + ny < -0.7 ? petalLight : petal));
    px.fillEllipse(x, y, k * 0.8, k * 0.8, FLOWER_HEART);
  });
  outlineAround(px, PIXEL_OUTLINE);
}

/** Ridge and furrow along `u`: lit upper side, shaded lower side, dark groove. Repeats per tile, so beds join up. */
function furrowTone(u: number, v: number, x: number, y: number, tones: BarkTones, wet: boolean): number {
  const row = v * FURROWS + (wave(wrap(u), SOIL_SEED + 1) - 0.5) * FURROW_WOBBLE;
  const f = wrap(row + (hashUnit(SOIL_SEED, Math.floor(x / 2), y, 3) - 0.5) * SOIL_DITHER);
  if (f < 0.18) {
    const glint = wet && hashUnit(SOIL_SEED, Math.floor(x / 4), y, 4) < WET_GLINT_CHANCE;
    return glint ? lerpColor(tones.shadow, WET_GLINT, 0.6) : tones.crevice;
  }
  if (f < 0.42) return tones.light;
  return f < 0.76 ? tones.mid : tones.shadow;
}

/** Distance (logical px) inside the bed's ragged outline, negative outside; `front` when the nearest side faces the viewer. */
function bedInset(u: number, v: number, size: number, mask: number): { depth: number; front: boolean } {
  const ragged = (t: number, salt: number) => BED_INSET + wave(wrap(t), SOIL_SEED + 10 + salt) * BED_RAGGED;
  const far = Number.POSITIVE_INFINITY;
  const north = mask & MASK_NORTH ? far : v * size - ragged(u, 0);
  const south = mask & MASK_SOUTH ? far : (1 - v) * size - ragged(u, 1);
  const west = mask & MASK_WEST ? far : u * size - ragged(v, 2);
  const east = mask & MASK_EAST ? far : (1 - u) * size - ragged(v, 3);
  const across = Math.min(west, east);
  const down = Math.min(north, south);
  const rounded = across < BED_CORNER && down < BED_CORNER ? BED_CORNER - Math.hypot(BED_CORNER - across, BED_CORNER - down) : far;
  return { depth: Math.min(across, down, rounded), front: Math.min(south, east) < Math.min(north, west) };
}

/** Distance (logical px) from the tile's edge to a point inside it (negative outside), with round corners and an uneven line: the pool's contours. */
function poolInset(u: number, v: number, size: number): number {
  const across = Math.min(u, 1 - u) * size;
  const down = Math.min(v, 1 - v) * size;
  const inset = across < POOL_CORNER && down < POOL_CORNER ? POOL_CORNER - Math.hypot(POOL_CORNER - across, POOL_CORNER - down) : Math.min(across, down);
  return inset - wave(wrap(Math.atan2(v - 0.5, u - 0.5) / (Math.PI * 2)), WATER_SEED + 1) * POOL_RAGGED;
}

/** `poolInset` of a pool that takes up `side` of the tile's width, in the tile's own px. */
function insetInPool(u: number, v: number, side: number, size: number): number {
  return poolInset((u - 0.5) / side + 0.5, (v - 0.5) / side + 0.5, size) * side;
}

/** The texels of a pool over `cover` of the tile, deepest first: the last one lies on the shore. */
function poolTexels(px: { width: number; height: number }, k: number, frame: TileFrame, cover: number): { x: number; y: number; u: number; v: number; inset: number }[] {
  const side = Math.sqrt(cover);
  const texels: { x: number; y: number; u: number; v: number; inset: number }[] = [];
  forEachTileTexel(px, k, frame, (x, y, u, v) => {
    if (u >= 0 && v >= 0 && u < 1 && v < 1) texels.push({ x, y, u, v, inset: insetInPool(u, v, side, frame.size) });
  });
  texels.sort((a, b) => b.inset - a.inset);
  return texels.slice(0, Math.round(texels.length * cover));
}

/** Colour of open water at moment `t` of the loop. Repeats per tile, so the waves of joined plots run on. */
function waterTone(u: number, v: number, t: number): number {
  const at = (i: number) => ((i % WATER_PATCHES) + WATER_PATCHES) % WATER_PATCHES;
  const bend = patchNoise(u * WATER_PATCHES, v * WATER_PATCHES, (i, j) => hashUnit(WATER_SEED, at(i), at(j))) * WATER_BEND;
  const crest = Math.sin(Math.PI * 2 * ((u + v) * WATER_WAVES + bend * 0.5 - t));
  return crest > WATER_CREST ? WATER_LIGHT : crest < WATER_TROUGH ? WATER_DEEP : WATER_MID;
}

/** Whether a point `distance` px from the plant's foot lies on a spreading ring at moment `t`. */
function ringAt(distance: number, t: number): boolean {
  for (let i = 0; i < WATER_RINGS; i++) {
    const age = wrap(t + i / WATER_RINGS);
    if (Math.abs(distance - age * WATER_RING_REACH) < 0.8 * (1 - age)) return true;
  }
  return false;
}

function forEachTileTexel(px: { width: number; height: number }, k: number, frame: TileFrame, visit: (x: number, y: number, u: number, v: number) => void): void {
  const bleed = TILE_BLEED / frame.size;
  forEachTexel(px, k, frame, { u: 0.5, v: 0.5 }, (x, y, u, v) => {
    if (u >= -bleed && v >= -bleed && u <= 1 + bleed && v <= 1 + bleed) visit(x, y, u, v);
  });
}

/** Every texel with its place on the ground; `centre` is the place under the middle of the texture. */
function forEachTexel(px: { width: number; height: number }, k: number, { mode, size, squash }: TileFrame, centre: { u: number; v: number }, visit: (x: number, y: number, u: number, v: number) => void): void {
  for (let y = 0; y < px.height; y++) {
    for (let x = 0; x < px.width; x++) {
      const sx = (x + 0.5 - px.width / 2) / k;
      const sy = (y + 0.5 - px.height / 2) / k;
      const u = (mode === 'isometric' ? (sx + sy / squash) / 2 : sx) / size + centre.u;
      const v = (mode === 'isometric' ? (sy / squash - sx) / 2 : sy) / size + centre.v;
      visit(x, y, u, v);
    }
  }
}

function toTexel(px: PixelCanvas, k: number, { mode, size, squash }: TileFrame, u: number, v: number): { x: number; y: number } {
  const wx = (u - 0.5) * size;
  const wy = (v - 0.5) * size;
  const sx = mode === 'isometric' ? wx - wy : wx;
  const sy = mode === 'isometric' ? (wx + wy) * squash : wy;
  return { x: Math.floor(px.width / 2 + sx * k), y: Math.floor(px.height / 2 + sy * k) };
}

/** One upright blade growing from (x, y): dark root, lit tip leaning sideways. */
function blade(px: PixelCanvas, x: number, y: number, tall: number, lean: number, root: number, tip: number): void {
  for (let dy = 0; dy < tall; dy++) px.set(x + (dy >= tall * 0.6 ? lean : 0), y - dy, dy >= tall * 0.5 ? tip : root);
}

/** Adds a 1-texel contour in the empty pixels around the shape (`PixelCanvas.outline` would eat thin blades). */
function outlineAround(px: PixelCanvas, color: number): void {
  const edge: [number, number][] = [];
  for (let y = 0; y < px.height; y++) {
    for (let x = 0; x < px.width; x++) {
      if (!px.filled(x, y) && (px.filled(x - 1, y) || px.filled(x + 1, y) || px.filled(x, y - 1) || px.filled(x, y + 1))) edge.push([x, y]);
    }
  }
  edge.forEach(([x, y]) => px.set(x, y, color));
}

function wrap(value: number): number {
  return value - Math.floor(value);
}

/** Smooth 0..1 noise over `t` in 0..1 that ends where it starts, so it continues into the next tile. */
function wave(t: number, seed: number): number {
  const at = t * EDGE_STEPS;
  const i = Math.floor(at);
  return lerp(hashUnit(seed, i % EDGE_STEPS, 0), hashUnit(seed, (i + 1) % EDGE_STEPS, 0), smooth(at - i));
}

function patchNoise(x: number, y: number, lattice: (i: number, j: number) => number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const tx = smooth(x - i);
  return lerp(lerp(lattice(i, j), lattice(i + 1, j), tx), lerp(lattice(i, j + 1), lattice(i + 1, j + 1), tx), smooth(y - j));
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
