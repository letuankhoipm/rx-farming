import { MASK_EAST, MASK_NORTH, MASK_SOUTH, MASK_WEST } from '../util/autotile.func';
import { lerpColor } from '../util/color.func';
import { ViewMode } from '../util/projection.func';
import { createSeededRandom, hashUnit } from '../util/seeded-random.func';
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

const GRASS_BASE = 0x64ad3e;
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
/** Waves across the tile, how far noise bends them, and how high a crest is lit. */
const WATER_WAVES = 3;
const WATER_BEND = 2.6;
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

/** Height of the earth bank under the field's front edges, in logical px. */
export const BANK_HEIGHT = 12;
const BANK_TURF = 3;

const FLOWER_COLORS = [0xe8556d, 0xf2cf4a, 0xf1ead8];
const FLOWER_HEART = 0xd98a2b;
export const DECOR_WIDTH = 14;
export const DECOR_HEIGHT = 14;

/** Logical texture size of one ground tile; the tile is centred in it. */
export function tileTextureSize({ mode, size, squash }: TileFrame): { width: number; height: number } {
  const margin = TILE_MARGIN * 2;
  return mode === 'isometric' ? { width: size * 2 + margin, height: Math.ceil(size * squash) * 2 + margin } : { width: size + margin, height: size + margin };
}

/** Lawn tile: soft patches of three leaf tones with short blades. Patches match at the borders of every variant. */
export function paintGrassTile(px: PixelCanvas, k: number, frame: TileFrame, variant: number): void {
  const leaves = leafTones(GRASS_BASE);
  const dark = lerpColor(leaves.mid, leaves.dark, GRASS_CONTRAST * 1.4);
  const light = lerpColor(leaves.mid, leaves.light, GRASS_CONTRAST);
  // Lattice points on the tile border come from a shared seed so that any two variants join smoothly.
  const lattice = (i: number, j: number) => {
    const border = i % GRASS_PATCHES === 0 || j % GRASS_PATCHES === 0;
    return hashUnit(GRASS_SEED + (border ? 0 : variant + 1), i % GRASS_PATCHES, j % GRASS_PATCHES);
  };
  forEachTileTexel(px, k, frame, (x, y, u, v) => {
    const value = patchNoise(wrap(u) * GRASS_PATCHES, wrap(v) * GRASS_PATCHES, lattice) + (hashUnit(GRASS_SEED + variant, x, y, 1) - 0.5) * GRASS_DITHER;
    px.set(x, y, value < GRASS_DARK_BELOW ? dark : value > GRASS_LIGHT_ABOVE ? light : leaves.mid);
  });

  const rand = createSeededRandom(GRASS_SEED + variant);
  for (let i = 0; i < GRASS_BLADE_TUFTS; i++) {
    const root = toTexel(px, k, frame, rand(), rand());
    const blades = 2 + Math.floor(rand() * 2);
    for (let b = 0; b < blades; b++) {
      const middle = b === 1;
      blade(px, root.x + (b - 1) * k, root.y, Math.round((1.5 + rand() * (middle ? 2 : 1)) * k), b - 1, leaves.dark, middle ? leaves.light : light);
    }
  }
}

/**
 * Tilled bed for an autotile `mask` (a set bit = soil continues on that side). Open sides get a ragged, outlined bank;
 * grass overlaps the front ones. `wet` paints the same bed in the colours of watered soil.
 */
export function paintSoilTile(px: PixelCanvas, k: number, frame: TileFrame, mask: number, wet: boolean): void {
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
      blade(px, x, y, tall, lean, GRASS_BLADE_TONES[0], GRASS_BLADE_TONES[2]);
      blade(px, x + k * lean, y, Math.max(2, tall - k), -lean, GRASS_BLADE_TONES[0], GRASS_BLADE_TONES[1]);
    }
  };
  fringe(MASK_SOUTH, (t) => [t, 1 - BED_INSET / frame.size]);
  fringe(MASK_EAST, (t) => [1 - BED_INSET / frame.size, t]);
}

/**
 * Water standing on a flooded plot: exactly `cover` of the tile's area, in the middle of the bed, so a mud bank stays
 * around it. A smaller pool is the same shape scaled down. `t` (0..1) is the moment in a seamless loop of drifting waves, glints and rings round the plant's foot. With `rain` the rings spread
 * from that many raindrops all over the water instead.
 */
export function paintFloodTile(px: PixelCanvas, k: number, frame: TileFrame, cover: number, t: number, rain = 0): void {
  const turn = Math.PI * 2;
  const side = Math.sqrt(cover);
  const texels: { x: number; y: number; u: number; v: number; inset: number }[] = [];
  forEachTileTexel(px, k, frame, (x, y, u, v) => {
    if (u >= 0 && v >= 0 && u < 1 && v < 1) texels.push({ x, y, u, v, inset: poolInset((u - 0.5) / side + 0.5, (v - 0.5) / side + 0.5, frame.size) * side });
  });
  // The shore is the contour that leaves the wanted share of the tile inside it.
  texels.sort((a, b) => b.inset - a.inset);
  const water = texels.slice(0, Math.round(texels.length * cover));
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
    const bend = patchNoise(u * 4, v * 4, (i, j) => hashUnit(WATER_SEED, i, j)) * WATER_BEND;
    const crest = Math.sin(turn * ((u + v) * 0.5 * WATER_WAVES + bend * 0.5 - t));
    const ring = rain
      ? drops.some((drop) => drop.age < 1 && Math.abs(Math.hypot(u - drop.u, v - drop.v) * frame.size - drop.age * RAIN_RING_REACH) < 0.9 * (1 - drop.age * 0.5))
      : ringAt(Math.hypot(u - 0.5, v - 0.5) * frame.size, t);
    px.set(x, y, ring || crest > WATER_CREST ? WATER_LIGHT : crest < WATER_TROUGH ? WATER_DEEP : WATER_MID);
  }

  // Glints: short level dashes that open, drift a little and close again, each in its own time.
  const inside = new Set(water.filter(({ inset }) => inset - shore > POOL_EDGE * 2).map(({ x, y }) => y * px.width + x));
  const rand = createSeededRandom(WATER_SEED);
  for (let i = 0; i < WATER_GLINTS * side; i++) {
    const root = toTexel(px, k, frame, 0.5 + (rand() - 0.5) * side * 0.84, 0.5 + (rand() - 0.5) * side * 0.84);
    const open = Math.sin(turn * (t + rand()));
    const half = Math.round((open * WATER_GLINT_LENGTH * (0.6 + rand() * 0.4) * k) / 2);
    const drift = Math.round(open * k);
    for (let dx = -half; dx <= half; dx++) {
      if (inside.has(root.y * px.width + root.x + dx + drift)) px.set(root.x + dx + drift, root.y, Math.abs(dx) > half * 0.6 ? WATER_LIGHT : WATER_GLINT);
    }
  }
}

/** Earth bank below one tile of the field's front edge: `left` faces the light, the right one is in shade. Isometric only. */
export function paintBank(px: PixelCanvas, k: number, frame: TileFrame, left: boolean): void {
  const soil = barkTones(SOIL_BASE);
  const leaves = leafTones(GRASS_BASE);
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
      else if (d < turf) color = left && d < turf - k ? leaves.mid : leaves.dark;
      else if (d < turf + k) color = soil.crevice;
      else if (d < strata) color = left ? (grain ? soil.light : soil.mid) : grain ? soil.mid : soil.shadow;
      else color = left ? (grain ? soil.mid : soil.shadow) : grain ? soil.shadow : soil.crevice;
      px.set(x, top + d, color);
    }
  }
}

/** Outlined clump of tall grass standing on the bottom row. */
export function paintTuft(px: PixelCanvas, k: number, variant: number): void {
  const leaves = leafTones(GRASS_BASE);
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

/** Whether a point `distance` px from the plant's foot lies on a spreading ring at moment `t`. */
function ringAt(distance: number, t: number): boolean {
  for (let i = 0; i < WATER_RINGS; i++) {
    const age = wrap(t + i / WATER_RINGS);
    if (Math.abs(distance - age * WATER_RING_REACH) < 0.8 * (1 - age)) return true;
  }
  return false;
}

function forEachTileTexel(px: PixelCanvas, k: number, { mode, size, squash }: TileFrame, visit: (x: number, y: number, u: number, v: number) => void): void {
  const bleed = TILE_BLEED / size;
  for (let y = 0; y < px.height; y++) {
    for (let x = 0; x < px.width; x++) {
      const sx = (x + 0.5 - px.width / 2) / k;
      const sy = (y + 0.5 - px.height / 2) / k;
      const u = (mode === 'isometric' ? (sx + sy / squash) / 2 : sx) / size + 0.5;
      const v = (mode === 'isometric' ? (sy / squash - sx) / 2 : sy) / size + 0.5;
      if (u >= -bleed && v >= -bleed && u <= 1 + bleed && v <= 1 + bleed) visit(x, y, u, v);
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
