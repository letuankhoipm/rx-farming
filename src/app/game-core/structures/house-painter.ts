import { PixelCanvas } from '@render/assets/pixel-canvas';
import { PIXEL_OUTLINE } from '@render/assets/pixel-palette';
import { lerpColor } from '@render/util/color.func';
import { HouseConfig, HouseSkin } from './house.config';
import { Footprint } from './structure.types';

/**
 * Pixel art of the house, painted by a tiny 2.5D painter: surfaces are placed in the world of the isometric view
 * (`x` along the columns, `y` along the rows, `z` up, one unit = one texel) and every screen pixel asks its surface for a
 * colour. The ground is skewed 2:1 like the tiles, so every edge steps cleanly and the house stands on its footprint.
 * No Pixi in here: the result is `PixelCanvas`es that `HouseRenderer` turns into textures.
 */

type V3 = readonly [number, number, number];
/** Colour of a point of a surface, or `undefined` to leave it empty. `s`, `t` run 0..1 over the surface; `w` is the world point. */
type Shader = (s: number, t: number, w: V3) => number | undefined;

export interface PaintedSprite {
  canvas: PixelCanvas;
  /** Pixel of the canvas that sits on the top corner of the footprint (the origin of the sprite). */
  anchor: { x: number; y: number };
}

export interface HouseSpriteSet {
  base: PaintedSprite;
  glow: PaintedSprite;
  roof: PaintedSprite;
  mailbox: PaintedSprite;
  /** One picket section along the columns / along the rows, one tile long. */
  fenceX: PaintedSprite;
  fenceY: PaintedSprite;
  smoke: PaintedSprite[];
  /** Where the smoke leaves the chimney, in pixels of `roof`. */
  chimneyTop: { x: number; y: number };
}

export interface HousePaintOptions {
  footprint: Footprint;
  doorOffset: { x: number; y: number };
  skin: HouseSkin;
  /** Texels per tile side (`tileSize / texelPx`). */
  tileTexels: number;
  wallHeight: number;
  roofHeight: number;
  decor: HouseConfig['decor'];
  smokeFrames: number;
}

/** Overhang of the roof, deck height, depth of the porch (fraction of a tile), thickness of the siding boards. */
const OVERHANG = 10;
const DECK = 10;
const PORCH_DEPTH = 0.5;
const BOARD = 6;
const SHINGLE = 5;
const SHADE_EAST = 0.2;
const DARK = 0x1a1020;

const hash = (a: number, b: number): number => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const darken = (color: number, amount: number): number => lerpColor(color, DARK, amount);

class Scene {
  public readonly canvas: PixelCanvas;
  constructor(
    public readonly width: number,
    public readonly height: number,
    public readonly ox: number,
    public readonly oy: number,
  ) {
    this.canvas = new PixelCanvas(width, height);
  }

  public project(x: number, y: number, z: number): [number, number] {
    return [x - y + this.ox, (x + y) / 2 - z + this.oy];
  }

  /** A parallelogram `p0 + s*u + t*v`; each pixel of it gets the colour of `shader`. `edge` rims it with that colour. */
  public quad(p0: V3, u: V3, v: V3, shader: Shader, edge?: number): void {
    const [x0, y0] = this.project(...p0);
    const ax = u[0] - u[1];
    const ay = (u[0] + u[1]) / 2 - u[2];
    const bx = v[0] - v[1];
    const by = (v[0] + v[1]) / 2 - v[2];
    const det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-6) return;
    const at = (px: number, py: number): [number, number] => {
      const dx = px + 0.5 - x0;
      const dy = py + 0.5 - y0;
      return [(dx * by - dy * bx) / det, (ax * dy - ay * dx) / det];
    };
    const inside = (px: number, py: number): boolean => {
      const [s, t] = at(px, py);
      return s >= 0 && s < 1 && t >= 0 && t < 1;
    };
    const xs = [0, ax, bx, ax + bx].map((d) => x0 + d);
    const ys = [0, ay, by, ay + by].map((d) => y0 + d);
    const minX = Math.max(0, Math.floor(Math.min(...xs)));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(...xs)));
    const minY = Math.max(0, Math.floor(Math.min(...ys)));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(...ys)));
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const [s, t] = at(px, py);
        if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
        const w: V3 = [p0[0] + s * u[0] + t * v[0], p0[1] + s * u[1] + t * v[1], p0[2] + s * u[2] + t * v[2]];
        const color = shader(s, t, w);
        if (color === undefined) continue;
        const rim = edge !== undefined && (!inside(px - 1, py) || !inside(px + 1, py) || !inside(px, py - 1) || !inside(px, py + 1));
        this.canvas.set(px, py, rim ? edge! : color);
      }
    }
  }

  /** The three faces of a box that the view sees: south (`y1`), east (`x1`) and the top. */
  public box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, faces: { south: Shader; east: Shader; top: Shader }, edge?: number): void {
    this.quad([x0, y1, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], faces.south, edge);
    this.quad([x1, y0, z0], [0, y1 - y0, 0], [0, 0, z1 - z0], faces.east, edge);
    this.quad([x0, y0, z1], [x1 - x0, 0, 0], [0, y1 - y0, 0], faces.top, edge);
  }

  /** A line between two world points, `thick` texels wide. */
  public line(a: V3, b: V3, thick: number, color: number): void {
    const [x0, y0] = this.project(...a);
    const [x1, y1] = this.project(...b);
    this.canvas.line(x0, y0, x1, y1, thick, thick, color);
  }
}

const flat = (color: number): Shader => () => color;

/** Solid box faces from one colour ramp: lit south side, shaded east side, light top. */
function solid(base: number, light: number, shade: number): { south: Shader; east: Shader; top: Shader } {
  return { south: flat(base), east: flat(shade), top: flat(light) };
}

export function paintHouse(o: HousePaintOptions): HouseSpriteSet {
  const { skin } = o;
  const T = o.tileTexels;
  const L = o.footprint.cols * T;
  const D = o.footprint.rows * T;
  const PD = Math.round(PORCH_DEPTH * T);
  const BD = D - PD;
  const WH = o.wallHeight;
  const RH = o.roofHeight;
  const ridgeY = BD / 2;
  const doorCol = o.doorOffset.x;
  const doorX0 = doorCol * T;
  const doorCx = doorX0 + T / 2;
  const porchX0 = Math.max(0, (doorCol - 1) * T);
  const porchX1 = Math.min(L, (doorCol + 2) * T);
  const chimney = { x0: L - 70, x1: L - 46, y0: ridgeY - 10, y1: ridgeY + 14, top: WH + RH + 30 };

  // The canvas holds the whole bounding box of the house, with room for the smoke.
  const pad = 6;
  const corners: [number, number][] = [];
  for (const x of [-OVERHANG - pad, L + OVERHANG + pad]) for (const y of [-OVERHANG - pad, D + OVERHANG + pad]) for (const z of [0, chimney.top + pad]) corners.push([x - y, (x + y) / 2 - z]);
  const minX = Math.min(...corners.map((c) => c[0]));
  const maxX = Math.max(...corners.map((c) => c[0]));
  const minY = Math.min(...corners.map((c) => c[1]));
  const maxY = Math.max(...corners.map((c) => c[1]));
  const width = Math.ceil(maxX - minX);
  const height = Math.ceil(maxY - minY);
  const ox = Math.round(-minX);
  const oy = Math.round(-minY);
  const make = (): Scene => new Scene(width, height, ox, oy);
  const sprite = (scene: Scene): PaintedSprite => ({ canvas: scene.canvas, anchor: { x: ox, y: oy } });

  // --- surfaces -----------------------------------------------------------------------------------------------------
  /** Clapboard siding: boards of `BOARD` texels with a lit lip, a shadow line under it and staggered end joints. */
  const siding = (dark: number): Shader => (_s, _t, w) => {
    const along = Math.abs(w[0] - w[1]);
    const z = w[2];
    const row = Math.floor(z / BOARD);
    const r = z - row * BOARD;
    const base = r < 1 ? skin.wall.shade : r >= BOARD - 1 ? skin.wall.light : hash(Math.floor(along / 9) + row * 7, row) > 0.93 ? skin.wall.stain : skin.wall.base;
    const joint = Math.floor(along + row * 17) % 46 === 0 && r >= 1 && r < BOARD - 1;
    return darken(joint ? skin.wall.shade : base, dark);
  };
  const brick = (dark: number): Shader => (_s, _t, w) => {
    const along = Math.abs(w[0] - w[1]);
    const row = Math.floor(w[2] / 4);
    const r = w[2] - row * 4;
    const col = Math.floor((along + (row % 2) * 4) / 8);
    const c = (along + (row % 2) * 4) - col * 8;
    if (r < 1 || c < 1) return darken(skin.brick.mortar, dark);
    return darken(hash(col, row) > 0.8 ? skin.brick.shade : skin.brick.base, dark);
  };
  const board = (color: number, shade: number): Shader => (_s, _t, w) => (Math.floor(w[2] / 3) % 2 === 0 ? color : shade);

  // --- base: walls, deck, steps, door, windows, posts, railings, furniture ---------------------------------------------
  const base = make();
  base.quad([0, BD, 0], [L, 0, 0], [0, 0, WH], siding(0));
  base.quad([L, 0, 0], [0, BD, 0], [0, 0, WH], siding(SHADE_EAST));
  // Foundation: a low stone band under the siding.
  const stone: Shader = (_s, _t, w) => (hash(Math.floor((w[0] - w[1]) / 7), Math.floor(w[2] / 4)) > 0.5 ? skin.stone.base : skin.stone.shade);
  base.quad([0, BD, 0], [L, 0, 0], [0, 0, 5], stone, PIXEL_OUTLINE);
  base.quad([L, 0, 0], [0, BD, 0], [0, 0, 5], (s, t, w) => darken(stone(s, t, w)!, SHADE_EAST), PIXEL_OUTLINE);

  // Deck of the porch: planks, with a skirt in front and at the east end.
  const plank: Shader = (_s, _t, w) => (Math.floor(w[1] / 5) % 2 === 0 ? skin.wood.light : skin.wood.base);
  const deckEnd = BD + PD;
  base.quad([0, BD, DECK], [L, 0, 0], [0, PD, 0], plank, PIXEL_OUTLINE);
  base.quad([0, deckEnd, 0], [L, 0, 0], [0, 0, DECK], stone, PIXEL_OUTLINE);
  base.quad([L, BD, 0], [0, PD, 0], [0, 0, DECK], (s, t, w) => darken(stone(s, t, w)!, SHADE_EAST), PIXEL_OUTLINE);

  // Steps in the door tile: three treads going down to the yard.
  const stepDepth = 9;
  for (let i = 0; i < 3; i++) {
    const top = Math.round((DECK * (3 - i - 1)) / 3) + 2;
    const y0 = deckEnd - stepDepth * (3 - i);
    const y1 = deckEnd - stepDepth * (2 - i);
    base.box(doorX0 + 6, doorX0 + T - 6, y0, y1, 0, top, { south: board(skin.wood.base, skin.wood.shade), east: flat(skin.wood.shade), top: flat(skin.wood.light) }, PIXEL_OUTLINE);
  }

  // Front door on the south wall, in the middle of the door tile.
  const DW = 28;
  const DH = 46;
  base.quad([doorCx - DW / 2, BD, DECK], [DW, 0, 0], [0, 0, DH], doorShader(skin, DW, DH), skin.door.shade);
  // Windows with shutters: one in every column that is two or more away from the door; one in the east wall.
  const windows: { p0: V3; u: V3; dark: number }[] = [];
  for (let col = 0; col < o.footprint.cols; col++) {
    if (Math.abs(col - doorCol) < 2) continue;
    windows.push({ p0: [col * T + T / 2 - 14, BD, DECK + 14], u: [1, 0, 0], dark: 0 });
  }
  windows.push({ p0: [L, ridgeY - 14, DECK + 14], u: [0, 1, 0], dark: SHADE_EAST });
  for (const w of windows) paintWindow(base, w.p0, w.u, 28, 34, skin, w.dark, false);

  // Furniture of the porch.
  if (o.decor.rockingChair) paintRockingChair(base, porchX0 + 14, BD + 20, DECK, skin);
  if (o.decor.flowerPots) {
    paintPot(base, doorX0 - 8, deckEnd - 22, DECK);
    paintPot(base, doorX0 + T + 8, deckEnd - 22, DECK);
  }

  // Posts, railings. The rails run along the whole deck except the steps.
  const railY = deckEnd - 3;
  const rail = (p0: V3, u: V3, length: number): void =>
    base.quad(p0, u, [0, 0, 22], (s, t) => {
      const x = s * length;
      const z = t * 22;
      if ((z >= 18 && z < 21) || (z >= 4 && z < 6)) return skin.trim;
      return z < 18 && z >= 6 && Math.floor(x) % 6 < 2 ? skin.trim : undefined;
    });
  const westPart = doorX0;
  const eastPart = L - (doorX0 + T);
  if (westPart > 0) rail([0, railY, DECK], [westPart, 0, 0], westPart);
  if (eastPart > 0) rail([doorX0 + T, railY, DECK], [eastPart, 0, 0], eastPart);
  const sideRail = (): void => base.quad([L - 3, BD, DECK], [0, PD, 0], [0, 0, 22], (s, t) => {
    const x = s * PD;
    const z = t * 22;
    if ((z >= 18 && z < 21) || (z >= 4 && z < 6)) return darken(skin.trim, SHADE_EAST);
    return z < 18 && z >= 6 && Math.floor(x) % 6 < 2 ? darken(skin.trim, SHADE_EAST) : undefined;
  });
  sideRail();
  const eaveZ = WH - 10;
  const postTop = eaveZ - 2;
  for (const px of [porchX0 + 6, porchX1 - 6]) base.box(px - 3, px + 3, railY - 3, railY + 3, DECK, postTop, { south: board(skin.trim, darken(skin.trim, 0.12)), east: flat(darken(skin.trim, 0.25)), top: flat(skin.trim) }, PIXEL_OUTLINE);

  // --- glow: the panes, painted again for the night ------------------------------------------------------------------
  const glow = make();
  for (const w of windows) paintWindow(glow, w.p0, w.u, 28, 34, skin, 0, true);

  // --- roof: gable end, main roof, chimney, porch roof ---------------------------------------------------------------
  const roof = make();
  // Triangle of the gable on the east wall, with an attic window.
  roof.quad([L, 0, WH], [0, BD, 0], [0, 0, RH], (s, t, w) => {
    if (t > 1 - Math.abs(2 * s - 1)) return undefined;
    const attic = Math.abs(s - 0.5) < 0.07 && t > 0.1 && t < 0.38;
    if (attic) return Math.abs(s - 0.5) < 0.012 || Math.abs(t - 0.24) < 0.012 ? skin.trim : darken(skin.glass, SHADE_EAST);
    return siding(SHADE_EAST)(s, t, w);
  });
  // The main (near) slope with shingles; the far slope is hidden behind it.
  const run = BD + OVERHANG - ridgeY;
  const slope = Math.hypot(run, RH);
  const shingles: Shader = (s, t) => {
    const d = (1 - t) * slope; // distance from the ridge down the slope
    const row = Math.floor(d / SHINGLE);
    const r = d - row * SHINGLE;
    const x = s * (L + 2 * OVERHANG);
    const tab = Math.floor((x + (row % 2) * 7) / 14);
    const tx = x + (row % 2) * 7 - tab * 14;
    if (t > 0.965) return skin.roof.light;
    if (t < 0.05) return skin.trim;
    if (r >= SHINGLE - 1 || tx < 1) return skin.roof.shade;
    const tone = hash(tab, row);
    return tone > 0.82 ? skin.roof.light : tone < 0.25 ? skin.roof.shade : skin.roof.base;
  };
  roof.quad([-OVERHANG, BD + OVERHANG, WH], [L + 2 * OVERHANG, 0, 0], [0, -run, RH], shingles, darken(skin.roof.shade, 0.5));
  // Edge board of the east end of the near slope.
  roof.line([L + OVERHANG, BD + OVERHANG, WH], [L + OVERHANG, ridgeY, WH + RH], 2, skin.trim);

  // Brick chimney, on the ridge near the east end; its lower edge follows the slope.
  const surface = (y: number): number => (y <= ridgeY ? WH + RH : WH + (RH * (BD + OVERHANG - y)) / run);
  const lowest = surface(chimney.y1);
  roof.quad([chimney.x0, chimney.y1, lowest], [chimney.x1 - chimney.x0, 0, 0], [0, 0, chimney.top - lowest], (s, t, w) => brick(0)(s, t, w), PIXEL_OUTLINE);
  roof.quad([chimney.x1, chimney.y0, lowest - 20], [0, chimney.y1 - chimney.y0, 0], [0, 0, chimney.top - lowest + 20], (s, t, w) => (w[2] < surface(w[1]) ? undefined : brick(SHADE_EAST)(s, t, w)), PIXEL_OUTLINE);
  roof.box(chimney.x0 - 2, chimney.x1 + 2, chimney.y0 - 2, chimney.y1 + 2, chimney.top, chimney.top + 4, { south: flat(skin.brick.shade), east: flat(darken(skin.brick.shade, 0.2)), top: flat(skin.brick.mortar) }, PIXEL_OUTLINE);

  // Porch roof: a shed roof over the door tile and its neighbours, on the two posts.
  const porchTop = eaveZ;
  const eaveY = deckEnd + 2;
  roof.quad([porchX0, BD, WH - 4], [porchX1 - porchX0, 0, 0], [0, eaveY - BD, porchTop - (WH - 4)], (s, t) => {
    const d = (1 - t) * (PD + 12);
    const row = Math.floor(d / SHINGLE);
    if (t < 0.12) return skin.trim;
    if (d - row * SHINGLE >= SHINGLE - 1) return skin.roof.shade;
    return hash(Math.floor(s * 12) + (row % 2) * 6, row) > 0.8 ? skin.roof.light : skin.roof.base;
  }, darken(skin.roof.shade, 0.5));
  roof.quad([porchX1, BD, WH - 4], [0, eaveY - BD, porchTop - (WH - 4)], [0, 0, -5], flat(darken(skin.trim, SHADE_EAST)), PIXEL_OUTLINE);

  // Smoke leaves the top of the chimney.
  const chimneyTop = base.project((chimney.x0 + chimney.x1) / 2, (chimney.y0 + chimney.y1) / 2, chimney.top + 4);

  base.canvas.outline(PIXEL_OUTLINE);
  roof.canvas.outline(PIXEL_OUTLINE);

  return {
    base: sprite(base),
    glow: sprite(glow),
    roof: sprite(roof),
    mailbox: paintMailbox(skin),
    fenceX: paintFence(skin, T, 'x'),
    fenceY: paintFence(skin, T, 'y'),
    smoke: Array.from({ length: Math.max(1, o.smokeFrames) }, (_, f) => paintSmoke(f, Math.max(1, o.smokeFrames))),
    chimneyTop: { x: chimneyTop[0], y: chimneyTop[1] },
  };
}

/** Size and anchor of the `base`, `glow` and `roof` sprites for a footprint: what an atlas frame must match. */
export function houseSpriteSize(footprint: Footprint, tileTexels: number, wallHeight: number, roofHeight: number): { width: number; height: number } {
  const set = paintHouse({ footprint, doorOffset: { x: Math.floor(footprint.cols / 2), y: footprint.rows - 1 }, skin: SIZE_SKIN, tileTexels, wallHeight, roofHeight, decor: { mailbox: false, picketFence: false, rockingChair: false, flowerPots: false, stonePath: false }, smokeFrames: 1 });
  return { width: set.base.canvas.width, height: set.base.canvas.height };
}

// --- details --------------------------------------------------------------------------------------------------------

function doorShader(skin: HouseSkin, w: number, h: number): Shader {
  return (s, t) => {
    const x = s * w;
    const y = t * h;
    if (x < 3 || x >= w - 3 || y >= h - 3) return skin.trim;
    // Raised panels: two tall ones below, two short ones above, each with a lit upper-left edge.
    const inner = w - 6;
    const half = inner / 2;
    const gap = 2;
    const cx = (x - 3) % half;
    const lowPanel = y > 4 && y < 28 && cx > gap && cx < half - gap;
    const highPanel = y > 32 && y < h - 8 && cx > gap && cx < half - gap;
    if (lowPanel || highPanel) {
      const edge = cx <= gap + 1 || (lowPanel ? y >= 27 : y >= h - 9);
      return edge ? lerpColor(skin.door.base, 0xffffff, 0.2) : skin.door.shade;
    }
    // Knob on the right.
    if (x > w - 9 && x < w - 6 && y > 24 && y < 27) return 0xe3c15a;
    return skin.door.base;
  };
}

/** A window of 2 x 3 square panes, a sill, and a pair of louvred shutters. */
function paintWindow(scene: Scene, p0: V3, u: V3, w: number, h: number, skin: HouseSkin, dark: number, night: boolean): void {
  const at = (dx: number, dz: number): V3 => [p0[0] + u[0] * dx, p0[1] + u[1] * dx, p0[2] + dz];
  const along: V3 = [u[0] * w, u[1] * w, 0];
  const glassColor = night ? skin.glassNight : skin.glass;
  const frame = skin.trim;
  const pane: Shader = (s, t) => {
    const x = s * w;
    const y = t * h;
    if (x < 2 || x >= w - 2 || y < 2 || y >= h - 2) return night ? undefined : darken(frame, dark);
    if (Math.abs(x - w / 2) < 1 || Math.abs(y - h / 3) < 1 || Math.abs(y - (2 * h) / 3) < 1) return night ? undefined : darken(frame, dark);
    const shine = (x + y) % 9 < 2 && x < w / 2;
    return darken(shine && !night ? lerpColor(glassColor, 0xffffff, 0.45) : glassColor, night ? 0 : dark);
  };
  if (night) {
    scene.quad(at(0, 0), along, [0, 0, h], pane);
    return;
  }
  // Louvres are shutters of half the window width, on both sides.
  const slat: Shader = (_s, t) => darken(Math.floor((t * h) / 3) % 2 === 0 ? skin.shutter : darken(skin.shutter, 0.22), dark);
  scene.quad(at(-9, 0), [u[0] * 8, u[1] * 8, 0], [0, 0, h], slat, PIXEL_OUTLINE);
  scene.quad(at(w + 1, 0), [u[0] * 8, u[1] * 8, 0], [0, 0, h], slat, PIXEL_OUTLINE);
  scene.quad(at(0, 0), along, [0, 0, h], pane, darken(skin.wall.shade, 0.4));
  scene.quad(at(-2, -3), [u[0] * (w + 4), u[1] * (w + 4), 0], [0, 0, 3], flat(darken(skin.trim, dark + 0.1)), PIXEL_OUTLINE);
}

function paintRockingChair(scene: Scene, x: number, y: number, z: number, skin: HouseSkin): void {
  const wood = skin.wood;
  scene.quad([x, y, z], [24, 0, 0], [0, 0, 28], (s, t) => {
    const px = Math.floor(s * 24);
    const py = Math.floor(t * 28);
    // Rocker: a shallow arc under the legs.
    if (py <= 1) return Math.abs(px - 12) < 12 - py * 2 ? wood.shade : undefined;
    if (py >= 8 && py <= 10 && px >= 2 && px <= 21) return wood.light; // seat
    if (px >= 2 && px <= 4 && py >= 8) return Math.floor(py / 3) % 2 === 0 ? wood.base : wood.light; // back slats
    if ((px === 4 || px === 20) && py > 1 && py < 8) return wood.shade; // legs
    if (px >= 19 && px <= 21 && py >= 10 && py <= 16) return wood.base; // arm
    return undefined;
  });
}

function paintPot(scene: Scene, x: number, y: number, z: number): void {
  const clay = 0xc2693e;
  scene.box(x - 5, x + 5, y - 4, y + 4, z, z + 8, { south: flat(clay), east: flat(darken(clay, 0.25)), top: flat(0x4a8a3a) }, PIXEL_OUTLINE);
  const [cx, cy] = scene.project(x, y, z + 9);
  scene.canvas.fillEllipse(cx, cy - 2, 6, 5, 0x4f9a3a);
  [[-3, -3, 0xf26b8a], [2, -4, 0xffd34e], [0, 0, 0xf26b8a], [4, -1, 0xffffff], [-4, 1, 0xffd34e]].forEach(([dx, dy, c]) => scene.canvas.set(Math.round(cx + dx), Math.round(cy + dy - 2), c));
}

/** The mailbox, on a post: a curved steel box with a red flag. Origin: the foot of the post. */
function paintMailbox(skin: HouseSkin): PaintedSprite {
  const scene = new Scene(40, 52, 20, 44);
  scene.box(-1.5, 1.5, -1.5, 1.5, 0, 30, { south: flat(skin.wood.base), east: flat(skin.wood.shade), top: flat(skin.wood.light) }, PIXEL_OUTLINE);
  const steel = 0x4a6a8f;
  scene.box(-9, 9, -4, 4, 30, 38, { south: flat(steel), east: flat(darken(steel, 0.25)), top: flat(lerpColor(steel, 0xffffff, 0.3)) }, PIXEL_OUTLINE);
  scene.box(9, 10.5, 2, 3.5, 32, 46, { south: flat(0xd4262c), east: flat(0xa31a20), top: flat(0xe85a5f) }, PIXEL_OUTLINE);
  scene.canvas.outline(PIXEL_OUTLINE);
  return { canvas: scene.canvas, anchor: { x: scene.ox, y: scene.oy } };
}

/** One tile of white picket fence. `axis` is the direction it runs in; the origin is its first foot on the ground. */
function paintFence(skin: HouseSkin, tile: number, axis: 'x' | 'y'): PaintedSprite {
  const white = skin.trim;
  const scene = axis === 'x' ? new Scene(tile + 8, tile / 2 + 36, 4, 30) : new Scene(tile + 8, tile / 2 + 36, tile + 4, 30);
  const length = tile;
  const dark = axis === 'x' ? 0 : SHADE_EAST;
  const shader: Shader = (s, t) => {
    const x = s * length;
    const z = t * 26;
    if ((z >= 5 && z < 8) || (z >= 16 && z < 19)) return darken(darken(white, 0.1), dark);
    const px = Math.floor(x) % 8;
    if (px >= 5) return undefined;
    const top = 22 + (px < 3 ? px : 4 - px);
    return z < top ? darken(px === 0 ? darken(white, 0.12) : white, dark) : undefined;
  };
  if (axis === 'x') scene.quad([0, 0, 0], [length, 0, 0], [0, 0, 26], shader);
  else scene.quad([0, 0, 0], [0, length, 0], [0, 0, 26], shader);
  scene.canvas.outline(PIXEL_OUTLINE);
  return { canvas: scene.canvas, anchor: { x: scene.ox, y: scene.oy } };
}

/** One frame of the smoke loop: three puffs rising and growing; a puff starts where the last frame's ended. */
function paintSmoke(frame: number, frames: number): PaintedSprite {
  const scene = new Scene(28, 44, 14, 42);
  const puffs = 3;
  for (let i = 0; i < puffs; i++) {
    const age = (frame / frames + i / puffs) % 1;
    const radius = 2 + age * 4.5;
    const x = 14 + Math.sin(age * 5 + i * 2) * 2.5 + age * 3;
    const y = 42 - age * 38;
    const tone = lerpColor(0xf4f1ea, 0xa9a6a6, age);
    scene.canvas.fillEllipse(x, y, radius, radius * 0.9, tone);
  }
  scene.canvas.outline(0x6a6670);
  return { canvas: scene.canvas, anchor: { x: scene.ox, y: scene.oy } };
}

const SIZE_SKIN: HouseSkin = {
  id: 'size',
  wall: { base: 0, shade: 0, light: 0, stain: 0 },
  roof: { base: 0, shade: 0, light: 0 },
  trim: 0,
  door: { base: 0, shade: 0 },
  shutter: 0,
  brick: { base: 0, shade: 0, mortar: 0 },
  wood: { base: 0, shade: 0, light: 0 },
  glass: 0,
  glassNight: 0,
  stone: { base: 0, shade: 0 },
};
