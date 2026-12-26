import { PaintedSprite } from '@render/structures/house-painter';
import { darken, Faces, flat, hash, lighten, Scene, Shader, solid, V3 } from '@render/structures/pixel-scene';
import { PenGround } from '@livestock/model/livestock.types';
import { Graphics } from 'pixi.js';
import { PIXEL_OUTLINE } from '../assets/pixel-palette';
import { Point } from '../core/coords.func';
import { hashUnit } from '@core/graphics/seeded-random.func';
import { parseColor } from './animal-painter';
import { PenView } from './pen-view';

/** The building at the back of a pen, chosen from its ground and width. */
export type ShelterStyle = 'coop' | 'barn' | 'sty' | 'hut';

const GROUND: Readonly<Record<PenGround, { base: number; spot: number; light: number }>> = {
  straw: { base: 0xd8b45a, spot: 0xb8913c, light: 0xf0d27c },
  mud: { base: 0x7a5534, spot: 0x5e3f25, light: 0x946a44 },
  grass: { base: 0x7fae4f, spot: 0x5f8f38, light: 0x9cc858 },
  water: { base: 0x5aa6c8, spot: 0x4a8fb0, light: 0xbfe6f2 },
};
const BANK = 0xb89a62;
const BANK_EDGE = 0x8a6f42;
const POST = 0x8a5a34;
const POST_DARK = 0x5e3a20;
const RAIL = 0xb07a46;

export function shelterStyle(pen: Pick<PenView, 'ground' | 'cols'>): ShelterStyle {
  if (pen.ground === 'water') return 'hut';
  if (pen.ground === 'mud') return 'sty';
  return pen.cols >= 4 ? 'barn' : 'coop';
}

/** The key a shelter's texture is cached under: everything that changes how it looks. */
export function shelterKey(pen: Pick<PenView, 'ground' | 'cols' | 'look' | 'level'>): string {
  const { wall, roof, trim } = pen.look;
  return `livestock:shelter:${shelterStyle(pen)}:${pen.cols}:${wall}:${roof}:${trim}:${Math.min(3, Math.max(1, pen.level))}`;
}

/**
 * The floor of a pen, flat in the ground plane (flat px of tile space, so it is skewed with the ground in the isometric
 * view): straw, mud, grass, or a pond with a sandy bank. Details are hashed from the tile, so a pen looks the same each time.
 */
export function drawPenGround(g: Graphics, pen: Pick<PenView, 'x' | 'y' | 'cols' | 'rows' | 'ground'>, size: number): void {
  const colors = GROUND[pen.ground] ?? GROUND.straw;
  const x0 = pen.x * size;
  const y0 = pen.y * size;
  const w = pen.cols * size;
  const h = pen.rows * size;
  g.rect(x0 - 3, y0 - 3, w + 6, h + 6).fill({ color: 0x10200c, alpha: 0.18 });
  if (pen.ground === 'water') {
    const rim = size * 0.28;
    g.rect(x0, y0, w, h).fill(BANK);
    g.roundRect(x0 + rim, y0 + size * 0.9, w - rim * 2, h - size * 0.9 - rim, size * 0.35).fill(BANK_EDGE);
    g.roundRect(x0 + rim + 2, y0 + size * 0.9 + 2, w - rim * 2 - 4, h - size * 0.9 - rim - 4, size * 0.32).fill(colors.base);
  } else {
    g.rect(x0, y0, w, h).fill(colors.base);
  }
  for (let ty = 0; ty < pen.rows; ty++) {
    for (let tx = 0; tx < pen.cols; tx++) {
      const wx = pen.x + tx;
      const wy = pen.y + ty;
      for (let i = 0; i < 5; i++) {
        const px = x0 + (tx + 0.1 + 0.8 * hashUnit(wx, wy, i, 1)) * size;
        const py = y0 + (ty + 0.1 + 0.8 * hashUnit(wx, wy, i, 2)) * size;
        const inWater = pen.ground === 'water' && ty > 0 && tx > 0 && tx < pen.cols - 1 && ty < pen.rows - 1;
        if (pen.ground === 'straw') {
          const len = 6 + 6 * hashUnit(wx, wy, i, 3);
          g.moveTo(px, py).lineTo(px + len, py + (hashUnit(wx, wy, i, 4) - 0.5) * 6).stroke({ width: 2, color: i % 2 ? colors.spot : colors.light });
        } else if (pen.ground === 'mud') {
          g.ellipse(px, py, 4 + 5 * hashUnit(wx, wy, i, 3), 2 + 3 * hashUnit(wx, wy, i, 4)).fill(i % 3 ? colors.spot : colors.light);
        } else if (pen.ground === 'grass') {
          g.moveTo(px, py).lineTo(px - 2, py - 6).moveTo(px + 2, py).lineTo(px + 3, py - 5).stroke({ width: 2, color: i % 2 ? colors.spot : colors.light });
        } else if (inWater) {
          g.moveTo(px, py).lineTo(px + 8, py).stroke({ width: 2, color: colors.light, alpha: 0.7 });
        } else {
          g.circle(px, py, 1.5).fill(BANK_EDGE);
        }
      }
    }
  }
}

/** Height of a fence post above the ground, in screen px; the two rails sit at these heights. */
export const FENCE_POST_HEIGHT = 18;
const RAIL_HEIGHTS = [6, 13];

/** One run of fence between two points on the ground (screen px), with a post at each end. */
export function drawFenceRun(g: Graphics, from: Point, to: Point, rail = RAIL): void {
  for (const h of RAIL_HEIGHTS) {
    g.moveTo(from.x, from.y - h).lineTo(to.x, to.y - h).stroke({ width: 4, color: PIXEL_OUTLINE });
    g.moveTo(from.x, from.y - h).lineTo(to.x, to.y - h).stroke({ width: 2, color: rail });
  }
  for (const p of [from, to]) {
    g.rect(p.x - 3, p.y - FENCE_POST_HEIGHT, 6, FENCE_POST_HEIGHT).fill(PIXEL_OUTLINE);
    g.rect(p.x - 2, p.y - FENCE_POST_HEIGHT + 1, 4, FENCE_POST_HEIGHT - 2).fill(POST);
    g.rect(p.x + 1, p.y - FENCE_POST_HEIGHT + 1, 1, FENCE_POST_HEIGHT - 2).fill(POST_DARK);
  }
}

/** Texels of a shelter per tile side: the grain of the trees (`tree.pixelDetail`) and the animals (`ANIMAL_TEXELS_PER_TILE`). */
export const SHELTER_TILE_TEXELS = 128;

/** Texels per tile side that the sizes of `SHAPES` and the painter are given in; other grains scale them. */
const DESIGN_TEXELS = 64;

export interface ShelterPaintOptions {
  /** Texels per tile side. */
  tileTexels?: number;
}

/** Shape of each kind of shelter, in texels at `DESIGN_TEXELS`. */
interface ShelterShape {
  wallH: number;
  /** Raised plank floor in front of the walls. */
  podium: number;
  /** Wooden posts under the floor: the hut by the pond. */
  stilts: number;
  roof: 'gable' | 'lean';
  /** Share of the back row's width the building takes, centred. */
  span: number;
  /** Door: width, height, and where it stands along the front (0..1). */
  door: { w: number; h: number; at: number; double: boolean };
  /** A plank ramp from the door down to the yard. */
  ramp: boolean;
}

const SHAPES: Readonly<Record<ShelterStyle, ShelterShape>> = {
  coop: { wallH: 30, podium: 8, stilts: 0, roof: 'gable', span: 0.58, door: { w: 14, h: 18, at: 0.68, double: false }, ramp: true },
  barn: { wallH: 46, podium: 5, stilts: 0, roof: 'gable', span: 1, door: { w: 30, h: 34, at: 0.5, double: true }, ramp: false },
  sty: { wallH: 24, podium: 3, stilts: 0, roof: 'lean', span: 1, door: { w: 0, h: 0, at: 0.5, double: false }, ramp: false },
  hut: { wallH: 26, podium: 0, stilts: 10, roof: 'gable', span: 0.5, door: { w: 14, h: 18, at: 0.5, double: false }, ramp: true },
};

const OVERHANG = 5;
const SHADE_EAST = 0.2;
const DOORWAY = 0x2a1c14;
const BARN_DOOR = 0x4a2c1c;
const OPEN_FRONT = 0x3a2618;
const GLASS = 0x2e4a5c;
const GLASS_GLINT = 0x8fc4dc;
const FLAG = 0xd4262c;
const FLAG_LIGHT = 0xf06a5c;

/**
 * The shelter on the back row of a pen. It has the 2.5D form of the farm's house (`house-painter.ts`, same painter and
 * projection) with its door on the front (`+y`) wall, as the house's is, so it opens onto the yard; but it keeps a look
 * of its own, so a pen never passes for the house: upright planks in the pen type's `wall` colour, a shingle roof in its
 * `roof` colour, and doors, windows and eaves framed in its `trim` colour. A chicken coop is a small gabled shed on a
 * plank floor with a ramp; a barn a tall one with braced double doors; a pig sty a low lean-to open at the front behind a
 * gate; the duck hut stands on posts by the pond. Level 2 adds a vent on the roof, level 3 a flag. The anchor is the top
 * corner of the back row (tile `(pen.x, pen.y)`), as the house's is the top corner of its footprint.
 *
 * Sizes are given at `DESIGN_TEXELS` and scaled to `tileTexels`: boards, shingles and doors keep their size on screen,
 * while seams and the outline stay one texel, so a finer grain gives finer detail, as the trees' `pixelDetail` does.
 */
export function paintShelter(pen: Pick<PenView, 'ground' | 'cols' | 'look' | 'level'>, options: ShelterPaintOptions = {}): PaintedSprite {
  const T = options.tileTexels ?? SHELTER_TILE_TEXELS;
  const k = T / DESIGN_TEXELS;
  /** A size at `DESIGN_TEXELS`, in texels of this grain. */
  const d = (n: number): number => Math.round(n * k);
  const style = shelterStyle(pen);
  const base = SHAPES[style];
  const shape: ShelterShape = {
    ...base,
    wallH: d(base.wallH),
    podium: d(base.podium),
    stilts: d(base.stilts),
    door: { ...base.door, w: d(base.door.w), h: d(base.door.h) },
  };
  const wallColor = parseColor(pen.look.wall, 0xc98d4f);
  const roofColor = parseColor(pen.look.roof, 0xb5452f);
  const trim = parseColor(pen.look.trim, 0xf2e3c2);
  const timber = darken(wallColor, 0.35);
  const L = Math.max(1, pen.cols) * T;
  // The body stands inside the fence of the back row and leaves the front of the row to the door and the ramp.
  const inner = (L - d(12)) * shape.span;
  const bx0 = Math.round((L - inner) / 2);
  const bx1 = bx0 + Math.round(inner);
  const by0 = d(6);
  const by1 = Math.round(T * 0.72);
  const W = bx1 - bx0;
  const D = by1 - by0;
  const floor = shape.stilts + shape.podium;
  const top = floor + shape.wallH;
  const overhang = d(OVERHANG);
  const ry0 = by0 - overhang;
  const ry1 = by1 + overhang;
  const nLen = (ry1 - ry0) / 2;
  // Steeper and the back slope turns edge-on to the view, where the painter cannot draw it cleanly.
  const ridgeH = shape.roof === 'gable' ? Math.round(nLen * 0.7) : 0;

  const pad = d(10);
  const corners: [number, number][] = [];
  for (const x of [-pad, L + pad]) for (const y of [-pad, T + pad]) for (const z of [0, top + ridgeH + d(30)]) corners.push([x - y, (x + y) / 2 - z]);
  const minX = Math.min(...corners.map((c) => c[0]));
  const minY = Math.min(...corners.map((c) => c[1]));
  const width = Math.ceil(Math.max(...corners.map((c) => c[0])) - minX);
  const height = Math.ceil(Math.max(...corners.map((c) => c[1])) - minY);
  const ox = Math.round(-minX);
  const oy = Math.round(-minY);
  const scene = new Scene(width, height, ox, oy);
  const deck = plankFloor(darken(wallColor, 0.15), k);
  const wall = (dark: number): Shader => plankWall(wallColor, trim, floor, top, dark, k);

  // Wooden posts and a plank deck under the duck hut.
  if (shape.stilts > 0) {
    const post = d(4);
    for (const px of [bx0 + d(4), (bx0 + bx1) / 2 - d(2), bx1 - d(8)]) {
      for (const py of [by0 + d(4), by1 - d(6)]) scene.box(px, px + post, py, py + post, 0, shape.stilts - d(2), solid(timber, lighten(timber, 0.15), darken(timber, 0.25)), PIXEL_OUTLINE);
    }
    scene.box(bx0 - d(3), bx1 + d(3), by0 - d(3), by1 + d(4), shape.stilts - d(2), shape.stilts, deck, PIXEL_OUTLINE);
  }
  // A raised plank floor along the front.
  if (shape.podium > 0) scene.box(bx0 - d(2), bx1 + d(2), by0, by1 + d(5), shape.stilts, floor, deck, PIXEL_OUTLINE);

  // Walls: the front (+y) lit, the east side shaded, as the house's.
  scene.quad([bx0, by1, floor], [W, 0, 0], [0, 0, shape.wallH], wall(0));
  const lean = shape.roof === 'lean';
  const backRise = d(8);
  scene.quad([bx1, by0, floor], [0, D, 0], [0, 0, shape.wallH + (lean ? backRise : 0)], (s, t, w) => {
    // Under a lean-to the side wall follows the slope of the roof.
    if (lean && w[2] > top + backRise * (1 - (w[1] - by0) / D)) return undefined;
    return wall(SHADE_EAST)(s, t, w);
  });

  const doorCx = bx0 + W * shape.door.at;
  if (style === 'sty') {
    // Open front behind a low gate.
    const gateInset = d(10);
    scene.quad([bx0 + gateInset, by1, floor], [W - 2 * gateInset, 0, 0], [0, 0, shape.wallH - d(7)], flat(OPEN_FRONT), darken(trim, 0.4));
    scene.quad([bx0 + gateInset, by1 + 0.5, floor], [W - 2 * gateInset, 0, 0], [0, 0, d(11)], gateShader(trim, W - 2 * gateInset, k));
  } else {
    const { w: dw, h: dh } = shape.door;
    scene.quad([doorCx - dw / 2, by1, floor], [dw, 0, 0], [0, 0, dh], doorShader(trim, dw, dh, shape.door.double, k), darken(trim, 0.5));
    if (shape.ramp) {
      const rampLength = Math.max(d(10), floor * 1.6);
      const ramp = darken(wallColor, 0.3);
      const slat = d(4);
      scene.quad([doorCx - dw / 2 + d(1), by1 + d(2), floor], [dw - d(2), 0, 0], [0, rampLength, -floor], (_s, t) => (Math.floor(t * rampLength) % slat === 0 ? darken(ramp, 0.25) : ramp), PIXEL_OUTLINE);
    }
    // Windows in the front, away from the door, and one in the east wall.
    const wy = floor + Math.round(shape.wallH * 0.45);
    const size = Math.min(d(10), Math.round(shape.wallH * 0.32));
    for (let x = bx0 + d(12); x + size < bx1 - d(8); x += d(40)) {
      if (Math.abs(x + size / 2 - doorCx) < dw / 2 + size + d(6)) continue;
      windowPane(scene, [x, by1, wy], [1, 0, 0], size, trim, 0, k);
    }
    windowPane(scene, [bx1, by0 + D / 2 - size / 2, wy], [0, 1, 0], size, trim, SHADE_EAST, k);
  }

  const edge = darken(roofColor, 0.55);
  const rx0 = bx0 - overhang;
  const rx1 = bx1 + d(3);
  const board = d(3);
  let ridgeTop: number;
  if (lean) {
    // A slab roof sloping down to the front.
    const back = top + backRise;
    scene.quad([rx0, ry0, back], [rx1 - rx0, 0, 0], [0, ry1 - ry0, -backRise - board], shingles(roofColor, ry0, 0, k), edge);
    fascia(scene, rx0, rx1, ry1, top - d(7), board, trim);
    ridgeTop = back;
  } else {
    // A gable roof with its ridge along the columns and a plank gable at the east end, as the house's upper roof.
    const eaveZ = top - d(1);
    const cy = (ry0 + ry1) / 2;
    const gableWall = wall(SHADE_EAST);
    const roofZ = (y: number): number => eaveZ + ridgeH * (1 - Math.abs(y - cy) / nLen);
    // The gable fills the east end up to the underside of the slopes.
    const gable: Shader = (s, t, w) => (w[2] > roofZ(w[1]) ? undefined : gableWall(s, t, [w[0], w[1], floor + d(12)]));
    scene.quad([bx1, by0, eaveZ], [0, D, 0], [0, 0, ridgeH], gable);
    fascia(scene, rx0, rx1, ry1, eaveZ - d(2), board, trim);
    // Barge boards along the east edge of both slopes, so the overhang has a thickness.
    const barge = flat(darken(roofColor, 0.35));
    scene.quad([rx1, ry0, eaveZ - board], [0, nLen, ridgeH], [0, 0, board], barge, PIXEL_OUTLINE);
    scene.quad([rx1, cy, eaveZ + ridgeH - board], [0, nLen, -ridgeH], [0, 0, board], barge, PIXEL_OUTLINE);
    scene.plane(eaveZ + (ridgeH * ry1) / nLen, 0, -ridgeH / nLen, [[rx0, cy], [rx1, cy], [rx1, ry1], [rx0, ry1]], shingles(lighten(roofColor, 0.08), ry1, 0, k), edge);
    scene.plane(eaveZ - (ridgeH * ry0) / nLen, 0, ridgeH / nLen, [[rx0, ry0], [rx1, ry0], [rx1, cy], [rx0, cy]], shingles(roofColor, ry0, 0.1, k), edge);
    const ridge = d(2);
    scene.box(rx0 - d(1), rx1 + d(1), cy - ridge, cy + ridge, eaveZ + ridgeH - d(1), eaveZ + ridgeH + ridge, solid(darken(roofColor, 0.2), roofColor, darken(roofColor, 0.4)), PIXEL_OUTLINE);
    ridgeTop = eaveZ + ridgeH + ridge;
  }

  const cyMid = (by0 + by1) / 2;
  if (pen.level >= 2) {
    // A vent on the roof.
    const vx = bx0 + d(16);
    const vz = lean ? top + backRise * 0.6 : ridgeTop - d(4);
    const vent = darken(roofColor, 0.4);
    const [stack, cap] = [d(3), d(5)];
    scene.box(vx - stack, vx + stack, cyMid - stack, cyMid + stack, vz, vz + d(9), solid(vent, lighten(vent, 0.2), darken(vent, 0.3)), PIXEL_OUTLINE);
    scene.box(vx - cap, vx + cap, cyMid - cap, cyMid + cap, vz + d(9), vz + d(11), solid(trim, lighten(trim, 0.2), darken(trim, 0.3)), PIXEL_OUTLINE);
  }
  if (pen.level >= 3) {
    // A flag on the ridge.
    const fx = bx1 - d(14);
    scene.line([fx, cyMid, ridgeTop], [fx, cyMid, ridgeTop + d(16)], Math.max(1, d(1)), PIXEL_OUTLINE);
    scene.quad([fx, cyMid, ridgeTop + d(10)], [d(9), 0, 0], [0, 0, d(6)], (s, t) => (s < 0.25 && t > 0.6 ? FLAG_LIGHT : FLAG), darken(FLAG, 0.5));
  }
  scene.canvas.outline(PIXEL_OUTLINE);
  return { canvas: scene.canvas, anchor: { x: ox, y: oy } };
}

/** Upright planks in the pen's colour, with a trim board at the foot and under the eaves; `k` scales the boards. */
function plankWall(color: number, trim: number, floor: number, top: number, dark: number, k: number): Shader {
  const light = lighten(color, 0.12);
  const seam = darken(color, 0.22);
  const plank = Math.round(6 * k);
  const knotRow = Math.round(7 * k);
  const footTrim = Math.round(3 * k);
  const eaveTrim = [Math.round(5 * k), Math.round(2 * k)];
  return (_s, _t, w) => {
    const along = Math.floor(Math.abs(w[0] - w[1]));
    const z = w[2] - floor;
    const height = top - floor;
    if (z < footTrim || (z >= height - eaveTrim[0] && z < height - eaveTrim[1])) return darken(z < footTrim ? darken(trim, 0.15) : trim, dark);
    if (along % plank === plank - 1) return darken(seam, dark);
    const knot = hash(Math.floor(along / plank), Math.floor(z / knotRow)) > 0.93 && z % knotRow === Math.round(3 * k) && along % plank === Math.round(2 * k);
    return darken(knot ? seam : along % plank === 0 ? light : color, dark);
  };
}

/** Boards of a deck or raised floor: lit front, shaded side, boards across the top; `k` scales the boards. */
function plankFloor(color: number, k: number): Faces {
  const board = Math.round(7 * k);
  const across = Math.round(5 * k);
  const boards = (dark: number): Shader => (_s, _t, w) => darken(Math.floor(Math.abs(w[0] - w[1])) % board === board - 1 ? darken(color, 0.25) : color, dark);
  return { south: boards(0.05), east: boards(SHADE_EAST + 0.05), top: (_s, _t, w) => (Math.floor(w[1]) % across === across - 1 ? darken(color, 0.2) : lighten(color, 0.08)) };
}

/** A door framed in trim: a dark doorway, or the barn's two braced leaves; `k` scales the frame and the boards. */
function doorShader(trim: number, w: number, h: number, double: boolean, k: number): Shader {
  const frame = Math.round(2 * k);
  const board = Math.round(4 * k);
  return (s, t) => {
    const x = Math.floor(s * w);
    const y = Math.floor(t * h);
    if (x < frame || x >= w - frame || y >= h - frame) return trim;
    if (!double) return DOORWAY;
    const leaf = w / 2;
    const lx = x < leaf ? x - frame : x - leaf;
    const lw = leaf - frame;
    if (Math.abs(x - leaf) < k) return darken(trim, 0.3);
    // A cross brace on each leaf, as the first barn had.
    const u = lx / lw;
    const v = y / (h - frame);
    if (Math.abs(u - v) < 0.07 || Math.abs(u - (1 - v)) < 0.07) return trim;
    return Math.floor(lx / board) % 2 === 0 ? BARN_DOOR : darken(BARN_DOOR, 0.2);
  };
}

/** The low gate of the open front: posts and two rails in the pen's trim colour; `k` scales the posts. */
function gateShader(color: number, width: number, k: number): Shader {
  const gap = Math.round(12 * k);
  const post = Math.round(2 * k);
  return (s, t) => {
    const x = Math.floor(s * width);
    const isPost = x % gap < post;
    const rail = (t > 0.25 && t < 0.4) || t > 0.75;
    if (!isPost && !rail) return undefined;
    return isPost ? darken(color, 0.25) : color;
  };
}

/** A square window: glass with a glint, in a trim frame; `k` scales the frame. */
function windowPane(scene: Scene, p0: V3, u: V3, size: number, trim: number, dark: number, k: number): void {
  const frame = Math.round(2 * k);
  scene.quad(p0, [u[0] * size, u[1] * size, 0], [0, 0, size], (s, t) => {
    const x = Math.floor(s * size);
    const y = Math.floor(t * size);
    if (x < frame || x >= size - frame || y < frame || y >= size - frame) return darken(trim, dark);
    const glint = x - frame < Math.max(1, Math.round(k)) && size - frame - 1 - y < Math.max(1, Math.round(k));
    return darken(glint ? GLASS_GLINT : GLASS, dark);
  }, darken(trim, dark + 0.45));
}

/** Rows of shingles running along the roof, every third row in shadow; `k` scales the shingles, seams stay a texel. */
function shingles(color: number, rimAlong: number, dark: number, k: number): Shader {
  const light = lighten(color, 0.15);
  const shadow = darken(color, 0.25);
  const rowH = 3 * k;
  const tile = Math.round(8 * k);
  const stagger = Math.round(4 * k);
  return (_s, _t, w) => {
    const slope = Math.abs(w[1] - rimAlong);
    const row = Math.floor(slope / rowH);
    const x = Math.floor(w[0]) + (row % 2) * stagger;
    if (slope - row * rowH < 1 && row % 3 === 0) return darken(shadow, dark);
    if (((x % tile) + tile) % tile === tile - 1) return darken(shadow, dark);
    return darken(hash(Math.floor(x / tile), row) > 0.85 ? light : color, dark);
  };
}

/** The trim board along the front eave. */
function fascia(scene: Scene, x0: number, x1: number, y: number, z: number, h: number, trim: number): void {
  scene.quad([x0, y, z], [x1 - x0, 0, 0], [0, 0, h], (_s, t) => (t > 0.7 ? lighten(trim, 0.15) : trim), PIXEL_OUTLINE);
}
