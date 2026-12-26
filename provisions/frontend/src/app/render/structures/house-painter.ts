import { Season } from '@farming/index';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { PIXEL_OUTLINE } from '@render/assets/pixel-palette';
import { HOUSE_SKINS, HouseConfig, HouseSkin } from './house.config';
import { darken, Faces, flat, hash, lighten, Scene, Shader, solid, V3 } from './pixel-scene';
import { Footprint } from '@render/structures/structure.types';

/**
 * Pixel art of the house: a Roman domus of the 1st century AD, painted with the 2.5D painter of `pixel-scene.ts`.
 * Ground floor of tufa blocks and cream stucco with a Pompeian red band, a wooden frieze with dentils, a travertine
 * podium, steps, door and pilasters; an upper storey of the same cream stucco with small shuttered windows; low terracotta tile
 * roofs (tegulae and imbrices) with antefixes, the upper one a traditional gable roof. No chimney, no glass, no
 * siding. No Pixi in here: the result is `PixelCanvas`es that `HouseRenderer` turns into textures.
 */

export interface PaintedSprite {
  canvas: PixelCanvas;
  /** Pixel of the canvas that sits on the top corner of the footprint (the origin of the sprite). */
  anchor: { x: number; y: number };
}

export interface HouseSpriteSet {
  /** Ground floor, podium, steps, door, pilasters, furniture of the entrance. */
  base: PaintedSprite;
  /** Slab roof of the wings, upper storey, gable roof and antefixes: the part that fades. */
  roof: PaintedSprite;
  /** Light of the night: doorway, lamp, brazier, windows and the windows. Same size as `base`. */
  glow: PaintedSprite;
  /** The vine on the east wall, one picture per season (bare in winter). Same size as `base`. */
  vine: Record<Season, PaintedSprite>;
  /** One section of the low garden wall, one tile long, along the columns / along the rows. */
  wallX: PaintedSprite;
  wallY: PaintedSprite;
  smoke: PaintedSprite[];
  /** Where the smoke leaves the kitchen vent, in pixels of `roof`. */
  ventTop: { x: number; y: number };
}

export interface HousePaintOptions {
  footprint: Footprint;
  doorOffset: { x: number; y: number };
  skin: HouseSkin;
  /** Texels per tile side (`tileSize / texelPx`). */
  tileTexels: number;
  groundHeight: number;
  upperHeight: number;
  decor: HouseConfig['decor'];
  smokeFrames: number;
}

const OVERHANG = 6;
const RIM_OVERHANG = 8;
const PODIUM = 6;
const SHADE_EAST = 0.2;
const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

export function paintHouse(o: HousePaintOptions): HouseSpriteSet {
  const { skin } = o;
  const T = o.tileTexels;
  const L = o.footprint.cols * T;
  const D = o.footprint.rows * T;
  const PD = Math.round(T / 2);
  const BD = D - PD;
  const H1 = o.groundHeight;
  const H2 = o.upperHeight;
  const doorCol = o.doorOffset.x;
  const doorX0 = doorCol * T;
  const doorCx = doorX0 + T / 2;
  // The upper storey stands back from the front and leaves a wing on each side.
  const wide = o.footprint.cols >= 3;
  const ux0 = wide ? T : 0;
  const ux1 = wide ? L - T : L;
  const uy1 = Math.max(40, BD - 24);
  const rimZ = H1 + H2 + 6;
  const topZ = rimZ + 8;

  // The canvas holds the whole bounding box of the house, with room for the smoke.
  const pad = 8;
  const corners: [number, number][] = [];
  for (const x of [-OVERHANG - pad, L + OVERHANG + pad]) for (const y of [-OVERHANG - pad, D + OVERHANG + pad + 16]) for (const z of [0, topZ + 22]) corners.push([x - y, (x + y) / 2 - z]);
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
  const stoneBlocks = (dark: number, z: number, along: number): number => {
    const row = Math.floor(z / 6);
    const r = z - row * 6;
    const col = Math.floor((along + (row % 2) * 9) / 18);
    const c = along + (row % 2) * 9 - col * 18;
    if (r < 1 || c < 1) return darken(skin.stone.shade, dark);
    const tone = hash(col, row);
    return darken(tone > 0.8 ? skin.stone.light : tone < 0.25 ? skin.stone.shade : skin.stone.base, dark);
  };
  /** Wooden band with dentils under a cornice (the yellow band of the reference). */
  const frieze = (dark: number, z0: number, z1: number, along: number, z: number): number | undefined => {
    if (z < z0 || z >= z1) return undefined;
    const top = z >= z1 - 1;
    const dentil = z < z0 + 3 && Math.floor(along) % 8 < 4;
    return darken(top ? skin.wood.light : dentil ? skin.wood.shade : skin.wood.base, dark);
  };
  const groundWall = (dark: number): Shader => (_s, _t, w) => {
    const along = Math.abs(w[0] - w[1]);
    const z = w[2];
    if (z < 12) return stoneBlocks(dark, z, along);
    if (z < 16) return darken(z < 13 ? darken(skin.red, 0.25) : skin.red, dark);
    const band = frieze(dark, H1 - 14, H1 - 4, along, z);
    if (band !== undefined) return band;
    if (z >= H1 - 4) return darken(skin.stucco.shade, dark);
    const grime = z < 22 ? 0.05 : 0;
    const n = hash(Math.floor(along / 3), Math.floor(z / 3));
    return darken(n > 0.96 ? skin.stucco.light : n > 0.88 ? skin.stucco.shade : skin.stucco.base, dark + grime);
  };
  const travertine = (dark: number): Shader => (_s, _t, w) => {
    const along = Math.abs(w[0] - w[1]);
    const joint = Math.floor(along) % 22 === 0 || Math.floor(w[2]) % 7 === 0;
    return darken(joint ? skin.travertine.shade : hash(Math.floor(along / 22), Math.floor(w[2] / 7)) > 0.7 ? skin.travertine.light : skin.travertine.base, dark);
  };
  const travertineFaces = (): Faces => ({ south: travertine(0), east: travertine(SHADE_EAST), top: flat(skin.travertine.light) });
  /** Plaster of the upper storey: the same cream stucco as the ground floor, with the same frieze under the eaves. */
  const upperWall = (dark: number, top: number): Shader => (_s, _t, w) => {
    const along = Math.abs(w[0] - w[1]);
    const z = w[2];
    const band = frieze(dark, top - 9, top - 3, along, z);
    if (band !== undefined) return band;
    if (z >= top - 3) return darken(skin.stucco.shade, dark);
    const n = hash(Math.floor(along / 3), Math.floor(z / 3));
    return darken(n > 0.96 ? skin.stucco.light : n > 0.88 ? skin.stucco.shade : skin.stucco.base, dark);
  };
  /** Tegulae (flat pans) with imbrices (raised covers) running down the slope; `across` is the world axis the ribs repeat along. */
  const tiles = (across: 0 | 1, rimAlong: number, dark: number): Shader => (_s, _t, w) => {
    const x = Math.floor(w[across]);
    const slope = Math.abs(w[1 - across] - rimAlong);
    const rib = ((x % 8) + 8) % 8;
    const course = Math.floor(slope / 9);
    const edge = slope - course * 9 < 1;
    if (rib === 7) return darken(skin.tile.shade, dark + 0.12);
    if (rib >= 5) return darken(rib === 5 ? skin.tile.light : skin.tile.base, dark);
    const tone = hash(Math.floor(x / 8), course);
    return darken(edge ? skin.tile.shade : tone > 0.8 ? skin.tile.light : tone < 0.2 ? skin.tile.shade : skin.tile.base, dark);
  };

  // --- base: ground floor, podium, steps, door, pilasters, entrance furniture -----------------------------------------
  const base = make();
  base.quad([0, BD, 0], [L, 0, 0], [0, 0, H1], groundWall(0));
  base.quad([L, 0, 0], [0, BD, 0], [0, 0, H1], groundWall(SHADE_EAST));

  // Podium along the front, with the steps in the door tile.
  const podiumFaces = travertineFaces();
  if (doorX0 > 0) base.box(0, doorX0, BD, D, 0, PODIUM, podiumFaces, PIXEL_OUTLINE);
  if (L - (doorX0 + T) > 0) base.box(doorX0 + T, L, BD, D, 0, PODIUM, podiumFaces, PIXEL_OUTLINE);
  const stepX0 = doorX0 + 5;
  const stepX1 = doorX0 + T - 5;
  [
    [2, D],
    [4, D - 9],
    [PODIUM, D - 18],
  ].forEach(([top, y1]) => base.box(stepX0, stepX1, BD, y1, 0, top, podiumFaces, PIXEL_OUTLINE));
  if (o.decor.mosaic) paintMosaic(base, doorCx, D);

  // Door: heavy double doors in a travertine frame with a threshold, between two engaged pilasters under a small entablature.
  const DW = 30;
  const DH = 42;
  base.box(doorCx - 17, doorCx + 17, BD, BD + 3, PODIUM, PODIUM + 1, travertineFaces(), PIXEL_OUTLINE);
  base.quad([doorCx - DW / 2, BD, PODIUM], [DW, 0, 0], [0, 0, DH], doorShader(skin, DW, DH), darken(skin.travertine.shade, 0.35));
  for (const px of [doorCx - DW / 2 - 9, doorCx + DW / 2 + 1]) paintPilaster(base, px, BD, H1, skin);
  const archZ = PODIUM + DH + 2;
  base.box(doorCx - 26, doorCx + 26, BD, BD + 4, archZ, archZ + 6, travertineFaces(), PIXEL_OUTLINE);
  base.box(doorCx - 30, doorCx + 30, BD, BD + 6, archZ + 6, archZ + 9, { south: flat(skin.travertine.light), east: flat(skin.travertine.shade), top: flat(skin.travertine.light) }, PIXEL_OUTLINE);

  // Small high windows with wooden shutters, in every column two or more away from the door, and one in the east wall.
  const windows: { p0: V3; u: V3; w: number; h: number; dark: number }[] = [];
  for (let col = 0; col < o.footprint.cols; col++) {
    if (Math.abs(col - doorCol) < 2) continue;
    windows.push({ p0: [col * T + T / 2 - 8, BD, PODIUM + 26], u: [1, 0, 0], w: 16, h: 16, dark: 0 });
  }
  windows.push({ p0: [L, BD / 2 - 8, PODIUM + 26], u: [0, 1, 0], w: 16, h: 16, dark: SHADE_EAST });
  for (const w of windows) paintOpening(base, w.p0, w.u, w.w, w.h, skin, w.dark);

  if (o.decor.lararium) paintLararium(base, L, BD - 46, skin);
  if (o.decor.bench) paintBench(base, 14, 54, BD + 5, skin);
  if (o.decor.amphorae) {
    paintAmphora(base, doorCx - 38, BD + 6, PODIUM, skin);
    paintAmphora(base, doorCx + 28, BD + 6, PODIUM, skin);
  }
  if (o.decor.pots) {
    paintPot(base, Math.min(doorX0 - 8, 70), BD + 14, PODIUM, 'olive', skin);
    paintPot(base, Math.max(doorX0 + T + 14, L - 36), BD + 14, PODIUM, 'laurel', skin);
  }
  if (o.decor.brazier) paintBrazier(base, L - 18, BD + 18, PODIUM, skin);
  // Oil lamp on a bracket beside the door.
  base.box(doorCx + 27, doorCx + 30, BD + 1, BD + 5, PODIUM + 28, PODIUM + 31, solid(skin.bronze, lighten(skin.bronze, 0.3), darken(skin.bronze, 0.3)), PIXEL_OUTLINE);
  base.canvas.outline(PIXEL_OUTLINE);

  // --- roof: wings, upper storey, gable roof and antefixes ---------------------------------------------------------
  const roof = make();
  const edge = darken(skin.tile.shade, 0.55);
  // Slab roof of the ground floor, sloping a little towards the front; the upper storey rises from it.
  const slabDrop = 5;
  roof.quad([-OVERHANG, -OVERHANG, H1], [L + 2 * OVERHANG, 0, 0], [0, BD + 2 * OVERHANG, -slabDrop], tiles(0, -OVERHANG, 0), edge);
  fascia(roof, -OVERHANG, L + OVERHANG, BD + OVERHANG, H1 - slabDrop - 4, 4, skin);
  roof.quad([L + OVERHANG, -OVERHANG, H1 - slabDrop - 4], [0, BD + 2 * OVERHANG, 0], [0, 0, 4 + slabDrop * 0.2], (_s, _t, w) => darken(skin.tile.shade, SHADE_EAST + (Math.floor(w[1]) % 8 < 2 ? 0.1 : 0)), PIXEL_OUTLINE);
  for (let x = -OVERHANG + 5; x < L + OVERHANG - 4; x += 12) antefix(roof, x, BD + OVERHANG, H1 - slabDrop - 4, skin);
  // Kitchen vent on the west wing: a terracotta pipe with a cap. It is where the smoke comes from.
  const vent = { x: Math.min(26, ux0 / 2 + 8), y: 48 };
  const ventZ = H1 - slabDrop * ((vent.y + OVERHANG) / (BD + 2 * OVERHANG)) - 1;
  roof.box(vent.x - 4, vent.x + 4, vent.y - 4, vent.y + 4, ventZ, ventZ + 16, solid(skin.terracotta, lighten(skin.terracotta, 0.3), darken(skin.terracotta, 0.3)), PIXEL_OUTLINE);
  roof.box(vent.x - 6, vent.x + 6, vent.y - 6, vent.y + 6, ventZ + 16, ventZ + 20, solid(skin.tile.base, skin.tile.light, skin.tile.shade), PIXEL_OUTLINE);
  const ventTop = roof.project(vent.x, vent.y, ventZ + 22);

  // Upper storey: orange stucco with a frieze, small shuttered windows.
  const uz = H1 - 3;
  const upperTop = H1 + H2;
  roof.quad([ux0, uy1, uz], [ux1 - ux0, 0, 0], [0, 0, H2 + 3], upperWall(0, upperTop - uz + uz));
  roof.quad([ux1, 0, uz], [0, uy1, 0], [0, 0, H2 + 3], upperWall(SHADE_EAST, upperTop));
  const span = ux1 - ux0;
  const count = Math.max(1, Math.round(span / 64));
  for (let i = 0; i < count; i++) paintOpening(roof, [ux0 + (span * (i + 0.5)) / count - 8, uy1, H1 + 12], [1, 0, 0], 16, 16, skin, 0);
  paintOpening(roof, [ux1, uy1 / 2 - 8, H1 + 12], [0, 1, 0], 16, 16, skin, SHADE_EAST);

  // Traditional gable roof of the upper storey: two tiled slopes meeting at a ridge along the columns, a stucco gable
  // at each end, wide eaves with antefixes.
  const rx0 = ux0 - RIM_OVERHANG;
  const rx1 = ux1 + 4;
  const ry0 = -RIM_OVERHANG;
  const ry1 = uy1 + RIM_OVERHANG;
  const eaveZ = upperTop - 2;
  const ridgeH = 28;
  const cy = (ry0 + ry1) / 2;
  const gable: Shader = (s, t, w) => {
    if (t > 1 - Math.abs(2 * s - 1)) return undefined;
    const z = w[2];
    const n = hash(Math.floor(w[1] / 6), Math.floor(z / 6));
    return darken(n > 0.96 ? skin.stucco.light : n > 0.88 ? skin.stucco.shade : skin.stucco.base, SHADE_EAST);
  };
  roof.quad([ux1, 0, upperTop - 2], [0, uy1, 0], [0, 0, ridgeH * (uy1 / (ry1 - ry0)) * 2 + 4], gable);
  fascia(roof, rx0, rx1, ry1, eaveZ - 2, 6, skin);
  const sLen = ry1 - cy;
  const nLen = cy - ry0;
  roof.plane(eaveZ + (ridgeH * ry1) / sLen, 0, -ridgeH / sLen, [[rx0, cy], [rx1, cy], [rx1, ry1], [rx0, ry1]], tiles(0, ry1, 0.1), edge);
  roof.plane(eaveZ - (ridgeH * ry0) / nLen, 0, ridgeH / nLen, [[rx0, ry0], [rx1, ry0], [rx1, cy], [rx0, cy]], tiles(0, ry0, 0), edge);
  // Ridge cap.
  roof.box(rx0 - 1, rx1 + 1, cy - 2, cy + 2, eaveZ + ridgeH - 1, eaveZ + ridgeH + 2, solid(skin.tile.base, skin.tile.light, skin.tile.shade), PIXEL_OUTLINE);
  for (let x = rx0 + 6; x < rx1 - 4; x += 12) antefix(roof, x, ry1, eaveZ - 2, skin);
  roof.canvas.outline(PIXEL_OUTLINE);

  // --- glow: what the lamps light at night -----------------------------------------------------------------------------
  const glow = make();
  const lampLight = skin.lamp;
  // Doorway, a warm light spilling on the steps, the lamp, the brazier and the windows.
  glow.quad([doorCx - DW / 2 + 2, BD, PODIUM + 2], [DW - 4, 0, 0], [0, 0, DH - 4], flat(lampLight));
  glow.quad([doorCx - 20, D, 0], [40, 0, 0], [0, 26, 0], (_s, _t, w) => (Math.floor(w[0] + w[1]) % 2 === 0 ? lampLight : undefined));
  halo(glow, doorCx + 28.5, BD + 3, PODIUM + 31, 9, lampLight);
  if (o.decor.brazier) halo(glow, L - 18, BD + 18, PODIUM + 19, 8, 0xff9a3c);
  for (const w of windows) glow.quad([w.p0[0] + w.u[0], w.p0[1] + w.u[1], w.p0[2] + 2], [w.u[0] * (w.w - 2), w.u[1] * (w.w - 2), 0], [0, 0, w.h - 4], flat(0xffb347));
  if (o.decor.lararium) glow.dot(L + 0.5, BD - 46 + 8, 20 + 17, lampLight);

  // --- vine on the east wall, one picture per season --------------------------------------------------------------------
  const vine = Object.fromEntries(SEASONS.map((season) => [season, sprite(paintVine(make(), season, L, BD, H1, skin))])) as Record<Season, PaintedSprite>;

  return {
    base: sprite(base),
    roof: sprite(roof),
    glow: sprite(glow),
    vine,
    wallX: paintWall(skin, T, 'x'),
    wallY: paintWall(skin, T, 'y'),
    smoke: Array.from({ length: Math.max(1, o.smokeFrames) }, (_, f) => paintSmoke(f, Math.max(1, o.smokeFrames))),
    ventTop: { x: ventTop[0], y: ventTop[1] },
  };
}

/** Size of the `base`, `roof`, `glow` and `vine` sprites for a footprint: what an atlas frame must match. */
export function houseSpriteSize(footprint: Footprint, tileTexels: number, groundHeight: number, upperHeight: number): { width: number; height: number } {
  const set = paintHouse({ footprint, doorOffset: { x: Math.floor(footprint.cols / 2), y: footprint.rows - 1 }, skin: HOUSE_SKINS['domus'], tileTexels, groundHeight, upperHeight, decor: { amphorae: false, pots: false, bench: false, brazier: false, lararium: false, vine: false, lowWall: false, mosaic: false, pavedForecourt: false }, smokeFrames: 1 });
  return { width: set.base.canvas.width, height: set.base.canvas.height };
}

// --- details --------------------------------------------------------------------------------------------------------

function doorShader(skin: HouseSkin, w: number, h: number): Shader {
  return (s, t) => {
    const x = Math.floor(s * w);
    const y = Math.floor(t * h);
    if (x < 2 || x >= w - 2 || y >= h - 2) return skin.travertine.base;
    const plank = Math.floor((x - 2) / 4) % 2 === 0;
    if (Math.abs(x - w / 2) < 1) return skin.oak.shade;
    // Bronze studs in rows on each leaf.
    if ((x - 2) % 7 === 3 && y % 8 === 4) return skin.bronze;
    if (x > w / 2 - 4 && x < w / 2 && y > 18 && y < 22) return skin.bronze; // ring
    return plank ? skin.oak.base : skin.oak.shade;
  };
}

/** A window of the Roman street wall: a small dark opening with a bar, and a wooden shutter folded back on its right side. */
function paintOpening(scene: Scene, p0: V3, u: V3, w: number, h: number, skin: HouseSkin, dark: number): void {
  const at = (dx: number, dz: number): V3 => [p0[0] + u[0] * dx, p0[1] + u[1] * dx, p0[2] + dz];
  scene.quad(
    at(0, 0),
    [u[0] * w, u[1] * w, 0],
    [0, 0, h],
    (s, t) => {
      const x = s * w;
      const y = t * h;
      if (Math.abs(y - h / 2) < 1 && x < w - 5) return darken(skin.wood.shade, dark);
      return darken(skin.hollow, dark);
    },
    darken(skin.travertine.shade, dark + 0.1),
  );
  const slat: Shader = (_s, t) => darken(Math.floor(t * h / 3) % 2 === 0 ? skin.wood.base : skin.wood.shade, dark);
  scene.quad(at(w - 6, 0), [u[0] * 7, u[1] * 7, 0], [0, 0, h], slat, darken(skin.wood.shade, 0.3));
}

function paintPilaster(scene: Scene, x: number, y: number, ground: number, skin: HouseSkin): void {
  const top = ground - 12;
  const flute: Shader = (_s, _t, w) => darken(Math.floor(w[0] - x) % 3 === 0 ? skin.travertine.shade : skin.travertine.base, 0);
  scene.box(x, x + 8, y, y + 3, PODIUM, top, { south: flute, east: flat(skin.travertine.shade), top: flat(skin.travertine.light) }, PIXEL_OUTLINE);
  const stone = { south: flat(skin.travertine.light), east: flat(skin.travertine.shade), top: flat(skin.travertine.light) };
  scene.box(x - 1, x + 9, y, y + 4, PODIUM, PODIUM + 3, stone, PIXEL_OUTLINE);
  scene.box(x - 1, x + 9, y, y + 4, top, top + 3, stone, PIXEL_OUTLINE);
}

/** The household shrine: an arched niche with a small statue and a flame, in the east wall. */
function paintLararium(scene: Scene, wallX: number, y0: number, skin: HouseSkin): void {
  const w = 16;
  const h = 24;
  const arch = (x: number, y: number, inset: number): boolean => {
    const half = w / 2 - inset;
    if (x < w / 2 - half || x >= w / 2 + half || y < inset) return false;
    const rise = h - 8;
    if (y <= rise) return true;
    const dy = y - rise;
    return (x + 0.5 - w / 2) ** 2 + dy * dy <= half * half;
  };
  scene.quad([wallX, y0, 18], [0, w, 0], [0, 0, h], (s, t) => {
    const x = Math.floor(s * w);
    const y = Math.floor(t * h);
    if (!arch(x, y, 0)) return undefined;
    if (!arch(x, y, 2)) return darken(skin.travertine.base, SHADE_EAST);
    if (y <= 3) return skin.red;
    if (x >= 7 && x <= 8 && y >= 4 && y <= 13) return skin.travertine.light; // statuette
    if (x >= 7 && x <= 8 && y === 14) return skin.lamp;
    return skin.hollow;
  });
}

function paintAmphora(scene: Scene, x: number, y: number, z: number, skin: HouseSkin): void {
  const w = 12;
  const h = 28;
  const ink = darken(skin.terracotta, 0.55);
  scene.quad([x, y, z], [w, 0, 0], [0, 0, h], (s, t) => {
    const px = s * w;
    const py = Math.floor(t * h);
    const c = w / 2;
    const b = (py - 2) / 17;
    const r = py < 2 ? 2.2 : py <= 19 ? 2 + 3.6 * Math.sin(b * Math.PI) : py <= 23 ? 2 : py <= 25 ? 3 : 0;
    const handle = py >= 20 && py <= 25 && Math.abs(Math.abs(px - c) - (r + 1.8)) < 0.8;
    if (r === 0 && !handle) return undefined;
    const d = Math.abs(px - c);
    if (!handle && d > r) return undefined;
    if (handle) return ink;
    if (d > r - 1) return ink;
    return px < c - 1 ? lighten(skin.terracotta, 0.22) : px > c + 1.5 ? darken(skin.terracotta, 0.25) : skin.terracotta;
  });
}

function paintPot(scene: Scene, x: number, y: number, z: number, plant: 'olive' | 'laurel', skin: HouseSkin): void {
  scene.box(x - 5, x + 5, y - 4, y + 4, z, z + 8, solid(skin.terracotta, lighten(skin.terracotta, 0.25), darken(skin.terracotta, 0.3)), PIXEL_OUTLINE);
  const [cx, cy] = scene.project(x, y, z + 9);
  const leaf = plant === 'olive' ? 0x8a9a5b : 0x3f7f3a;
  const deep = plant === 'olive' ? 0x5f6e3c : 0x2a5a2a;
  scene.canvas.fillEllipse(cx, cy - 6, 7, 8, deep);
  scene.canvas.fillEllipse(cx - 1, cy - 7, 5, 6, leaf);
  if (plant === 'olive') [[-2, -8], [2, -5], [0, -10]].forEach(([dx, dy]) => scene.canvas.set(Math.round(cx + dx), Math.round(cy + dy), 0x2f3320));
}

function paintBench(scene: Scene, x0: number, x1: number, y: number, skin: HouseSkin): void {
  const faces = travertineFaces2(skin);
  scene.box(x0, x0 + 6, y, y + 8, PODIUM, PODIUM + 8, faces, PIXEL_OUTLINE);
  scene.box(x1 - 6, x1, y, y + 8, PODIUM, PODIUM + 8, faces, PIXEL_OUTLINE);
  scene.box(x0 - 2, x1 + 2, y - 1, y + 9, PODIUM + 8, PODIUM + 11, faces, PIXEL_OUTLINE);
}

const travertineFaces2 = (skin: HouseSkin): Faces => solid(skin.travertine.base, skin.travertine.light, skin.travertine.shade);

/** A bronze bowl on a tripod, with embers. */
function paintBrazier(scene: Scene, x: number, y: number, z: number, skin: HouseSkin): void {
  const top = z + 16;
  for (const [dx, dy] of [[-5, -3], [5, -3], [0, 5]]) scene.line([x + dx, y + dy, z], [x, y, top], 1, darken(skin.bronze, 0.35));
  scene.box(x - 6, x + 6, y - 5, y + 5, top, top + 4, solid(skin.bronze, lighten(skin.bronze, 0.3), darken(skin.bronze, 0.3)), PIXEL_OUTLINE);
  const [cx, cy] = scene.project(x, y, top + 4);
  scene.canvas.fillEllipse(cx, cy, 4, 2, 0xff7a2a);
  scene.canvas.set(Math.round(cx), Math.round(cy - 1), 0xffd36e);
}

/** A mosaic doormat on the ground at the foot of the steps: a black and white meander. */
function paintMosaic(scene: Scene, cx: number, frontY: number): void {
  const w = 34;
  const d = 12;
  scene.quad([cx - w / 2, frontY + 2, 0], [w, 0, 0], [0, d, 0], (s, t) => {
    const x = Math.floor(s * w);
    const y = Math.floor(t * d);
    if (x < 2 || x >= w - 2 || y < 2 || y >= d - 2) return 0xe9e2cf;
    const cell = Math.floor((x - 2) / 3) + Math.floor((y - 2) / 3);
    return cell % 2 === 0 ? 0x222018 : 0xe9e2cf;
  }, 0x222018);
}

/** Tile edge of a roof: a band of terracotta with ribs. */
function fascia(scene: Scene, x0: number, x1: number, y: number, z: number, h: number, skin: HouseSkin): void {
  scene.quad([x0, y, z], [x1 - x0, 0, 0], [0, 0, h], (_s, t, w) => {
    const rib = Math.floor(w[0]) % 8;
    if (t > 0.8) return skin.tile.light;
    if (rib === 7) return darken(skin.tile.shade, 0.1);
    return rib >= 5 ? skin.tile.base : skin.tile.shade;
  }, PIXEL_OUTLINE);
}

/** Decorative end tile at the front eave. */
function antefix(scene: Scene, x: number, y: number, z: number, skin: HouseSkin): void {
  scene.box(x, x + 5, y - 1, y + 1, z, z + 6, solid(skin.antefix, lighten(skin.antefix, 0.3), darken(skin.antefix, 0.3)), darken(skin.antefix, 0.6));
}

function halo(scene: Scene, x: number, y: number, z: number, radius: number, color: number): void {
  const [cx, cy] = scene.project(x, y, z);
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= 2) scene.canvas.set(Math.round(cx + dx), Math.round(cy + dy), color);
      else if (d <= radius && (dx + dy) % 2 === 0) scene.canvas.set(Math.round(cx + dx), Math.round(cy + dy), color);
    }
  }
}

/**
 * Vine on the east wall: a few stems climbing from the foot of the wall. Green and full in summer, light and sparse in
 * spring, golden with grapes in autumn, bare stems in winter.
 */
function paintVine(scene: Scene, season: Season, wallX: number, wallY: number, height: number, skin: HouseSkin): Scene {
  const v = skin.vine;
  const root = 28;
  const reach = Math.min(wallY - 56, 56);
  const climb = Math.min(height - 8, 52);
  const density = season === 'summer' ? 1 : season === 'autumn' ? 0.85 : season === 'spring' ? 0.4 : 0;
  const leaf = season === 'autumn' ? v.autumn : v.leaf;
  const dark = season === 'autumn' ? v.autumnDark : v.leafDark;
  for (let branch = 0; branch < 4; branch++) {
    let y = root + (branch - 1.5) * 5;
    for (let z = 2; z < climb - branch * 4; z += 2) {
      y = Math.min(root + reach, Math.max(root - 14, y + Math.round(Math.sin(z * 0.23 + branch * 1.7) * 1.4)));
      scene.dot(wallX + 0.5, y, z, v.stem);
      if (density === 0 || hash(z + branch * 31, 7) > density) continue;
      const side = hash(z, branch) > 0.5 ? 1 : -1;
      const ly = y + side * 3;
      scene.dot(wallX + 1, ly, z, leaf);
      scene.dot(wallX + 1, ly + side, z + 1, dark);
      scene.dot(wallX + 1, ly - side, z + 1, leaf);
      scene.dot(wallX + 1, ly, z - 1, dark);
      if (season === 'autumn' && hash(z, branch + 5) > 0.85) {
        scene.dot(wallX + 1, ly, z - 3, v.grape);
        scene.dot(wallX + 1, ly + side, z - 4, v.grape);
      }
    }
  }
  return scene;
}

/** One tile of low stuccoed garden wall with a terracotta cap. The origin is its first foot on the ground. */
function paintWall(skin: HouseSkin, tile: number, axis: 'x' | 'y'): PaintedSprite {
  const scene = axis === 'x' ? new Scene(tile + 10, tile / 2 + 30, 5, 22) : new Scene(tile + 10, tile / 2 + 30, tile + 5, 22);
  const dark = axis === 'x' ? 0 : SHADE_EAST;
  const side: Shader = (_s, _t, w) => {
    const along = Math.abs(w[0] - w[1]);
    const z = w[2];
    if (z < 4) return stoneRow(skin, along, z, dark);
    return darken(hash(Math.floor(along / 4), Math.floor(z / 4)) > 0.9 ? skin.stucco.shade : skin.stucco.base, dark);
  };
  const cap = solid(skin.tile.base, skin.tile.light, skin.tile.shade);
  if (axis === 'x') {
    scene.box(0, tile, -3, 3, 0, 14, { south: side, east: flat(darken(skin.stucco.base, SHADE_EAST)), top: flat(skin.stucco.light) }, PIXEL_OUTLINE);
    scene.box(-1, tile + 1, -4, 4, 14, 18, cap, PIXEL_OUTLINE);
  } else {
    scene.box(-3, 3, 0, tile, 0, 14, { south: flat(skin.stucco.base), east: side, top: flat(skin.stucco.light) }, PIXEL_OUTLINE);
    scene.box(-4, 4, -1, tile + 1, 14, 18, cap, PIXEL_OUTLINE);
  }
  return { canvas: scene.canvas, anchor: { x: scene.ox, y: scene.oy } };
}

function stoneRow(skin: HouseSkin, along: number, z: number, dark: number): number {
  const col = Math.floor((along + 4) / 12);
  return darken(Math.floor(along + 4) % 12 === 0 || z < 1 ? skin.stone.shade : hash(col, 3) > 0.7 ? skin.stone.light : skin.stone.base, dark);
}

/** One frame of the smoke loop: three puffs rising and growing. */
function paintSmoke(frame: number, frames: number): PaintedSprite {
  const scene = new Scene(28, 44, 14, 42);
  const puffs = 3;
  for (let i = 0; i < puffs; i++) {
    const age = (frame / frames + i / puffs) % 1;
    const radius = 2 + age * 4.5;
    const x = 14 + Math.sin(age * 5 + i * 2) * 2.5 + age * 3;
    const y = 42 - age * 38;
    const t = age;
    const tone = (Math.round(0xf4 + (0xa9 - 0xf4) * t) << 16) | (Math.round(0xf1 + (0xa6 - 0xf1) * t) << 8) | Math.round(0xea + (0xa6 - 0xea) * t);
    scene.canvas.fillEllipse(x, y, radius, radius * 0.9, tone);
  }
  scene.canvas.outline(0x6a6670);
  return { canvas: scene.canvas, anchor: { x: scene.ox, y: scene.oy } };
}
