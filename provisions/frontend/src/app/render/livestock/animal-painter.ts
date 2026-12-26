import { PaintedSprite } from '@render/structures/house-painter';
import { AnimalAnimation, AnimalPainter } from '@livestock/model/livestock.types';
import { PixelCanvas } from '../assets/pixel-canvas';
import { PIXEL_OUTLINE } from '../assets/pixel-palette';
import { lerpColor } from '@core/graphics/color.func';
import { AnimalLook } from './pen-view';

/** Frames each animation steps through. */
export const ANIMAL_FRAME_COUNTS: Readonly<Record<AnimalAnimation, number>> = { idle: 2, walk: 4, eat: 2, sleep: 2, sick: 2, ready: 2 };

/** How long one frame of each animation shows, in ms. */
export const ANIMAL_FRAME_MS: Readonly<Record<AnimalAnimation, number>> = { idle: 700, walk: 160, eat: 260, sleep: 1200, sick: 900, ready: 700 };

/**
 * Texels of an animal per tile side: two per screen px, the detail of the trees and crops (`tree.pixelDetail`). The
 * shapes below are laid out in units of a 24-unit tile and drawn at `U` texels per unit.
 */
export const ANIMAL_TEXELS_PER_TILE = 128;
const U = ANIMAL_TEXELS_PER_TILE / 24;

const SICK_TINT = 0x9cc79a;
const HORN = 0xe8dcc0;
const HOOF = 0x3b3430;
const EYE = 0x1b120d;
const GLINT = 0xffffff;
const SHEEP_EYE = 0xc8a050;

/** What a frame shows: how the body bobs, where the legs are, the head, and whether it lies down. */
interface Pose {
  dy: number;
  /** Walk cycle, 0..3: legs together, apart, together, apart the other way. */
  legs: number;
  head: 'up' | 'down' | 'low';
  /** Extra drop of the head (pecking, nodding). */
  headDy: number;
  lying: boolean;
  eyesShut: boolean;
  sick: boolean;
}

function poseOf(animation: AnimalAnimation, frame: number): Pose {
  const pose: Pose = { dy: 0, legs: 0, head: 'up', headDy: 0, lying: false, eyesShut: false, sick: false };
  switch (animation) {
    case 'idle':
    case 'ready':
      pose.headDy = frame % 2;
      break;
    case 'walk':
      pose.legs = frame % 4;
      pose.dy = frame % 2 === 1 ? -1 : 0;
      break;
    case 'eat':
      pose.head = 'down';
      pose.headDy = frame % 2;
      break;
    case 'sleep':
      pose.lying = true;
      pose.eyesShut = true;
      pose.dy = frame % 2;
      break;
    case 'sick':
      pose.sick = true;
      pose.head = 'low';
      pose.eyesShut = frame % 2 === 1;
      break;
  }
  return pose;
}

/** `#rrggbb` (or `rrggbb`) as a number; a bad colour is grey. */
export function parseColor(value: string | undefined, fallback = 0x888888): number {
  if (!value) return fallback;
  const n = Number.parseInt(value.replace('#', ''), 16);
  return Number.isFinite(n) ? n : fallback;
}

function rect(canvas: PixelCanvas, x: number, y: number, w: number, h: number, color: number): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) canvas.set(Math.round(x) + i, Math.round(y) + j, color);
}

/** The key one frame is baked and cached under. */
export function animalFrameKey(look: AnimalLook, animation: AnimalAnimation, frame: number, fleece = 1): string {
  const bucket = look.painter === 'sheep' ? Math.round(Math.min(1, Math.max(0, fleece)) * 4) : 0;
  return `livestock:${look.painter}:${look.color}:${look.accent}:${look.detail ?? ''}:${animation}:${frame % ANIMAL_FRAME_COUNTS[animation]}:${bucket}`;
}

/**
 * One frame of an animal, in the pixel art of the crops and trees (`ANIMAL_TEXELS_PER_TILE`, light from the upper left,
 * five tones dithered at their edges, each body part outlined in a dark tone of its own colour and the whole in the
 * dark contour), facing right; the renderer flips it to face left. The anchor is the middle of its feet. No Pixi: the
 * renderer bakes it.
 */
export function paintAnimal(look: AnimalLook, animation: AnimalAnimation, frame: number, fleece = 1): PaintedSprite {
  const pose = poseOf(animation, frame % ANIMAL_FRAME_COUNTS[animation]);
  const painters: Record<AnimalPainter, () => PaintedSprite> = {
    bird: () => paintBird(look, pose),
    cow: () => paintQuadruped(look, pose, COW),
    pig: () => paintQuadruped(look, pose, PIG),
    sheep: () => paintQuadruped(look, pose, SHEEP, Math.min(1, Math.max(0, Math.round(fleece * 4) / 4))),
  };
  return (painters[look.painter] ?? painters.bird)();
}

// ---------------------------------------------------------------------------------------------------------------------
// Drawing kit: tones, lit shapes laid out in units, and parts on layers of their own.

/** Five tones of one colour, and the dark tone its parts are outlined in. */
interface Tones {
  hi: number;
  light: number;
  mid: number;
  shade: number;
  deep: number;
  line: number;
}

function tonesOf(base: number): Tones {
  return {
    hi: lerpColor(base, 0xffffff, 0.42),
    light: lerpColor(base, 0xffffff, 0.2),
    mid: base,
    shade: lerpColor(base, 0x000000, 0.17),
    deep: lerpColor(base, 0x000000, 0.34),
    line: lerpColor(base, PIXEL_OUTLINE, 0.7),
  };
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** The tone for light `v` (about -1..1), dithered where two tones meet so the shading reads as a soft ramp. */
function pick(t: Tones, v: number, x: number, y: number): number {
  const w = v + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * 0.16;
  return w > 0.6 ? t.hi : w > 0.25 ? t.light : w > -0.22 ? t.mid : w > -0.58 ? t.shade : t.deep;
}

/** Colour of one texel `(x, y)` of a shape, from the light `v` on it there. */
type Paint = (x: number, y: number, v: number) => number;

const toned =
  (t: Tones, bias = 0): Paint =>
  (x, y, v) =>
    pick(t, v + bias, x, y);

/** An ellipse in units: centre and radii. */
type Oval = readonly [cx: number, cy: number, rx: number, ry: number];

/**
 * The union of ellipses (units), lit as one round body: the light comes from the upper left of the first one, and each
 * edge darkens as it turns away.
 */
function blobs(c: PixelCanvas, ovals: readonly Oval[], paint: Paint): void {
  const [mx, my, mrx, mry] = ovals[0];
  const x0 = Math.floor(Math.min(...ovals.map((o) => o[0] - o[2])) * U);
  const x1 = Math.ceil(Math.max(...ovals.map((o) => o[0] + o[2])) * U);
  const y0 = Math.floor(Math.min(...ovals.map((o) => o[1] - o[3])) * U);
  const y1 = Math.ceil(Math.max(...ovals.map((o) => o[1] + o[3])) * U);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = (x + 0.5) / U;
      const py = (y + 0.5) / U;
      let edge = Infinity;
      for (const [cx, cy, rx, ry] of ovals) edge = Math.min(edge, ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2);
      if (edge > 1) continue;
      const nx = Math.max(-1.2, Math.min(1.2, (px - mx) / mrx));
      const ny = Math.max(-1.2, Math.min(1.2, (py - my) / mry));
      c.set(x, y, paint(x, y, -(0.5 * nx + 0.72 * ny) - 0.42 * edge * edge));
    }
  }
}

function ellipse(c: PixelCanvas, cx: number, cy: number, rx: number, ry: number, paint: Paint): void {
  blobs(c, [[cx, cy, rx, ry]], paint);
}

/** A tapered limb (units) from `(x0, y0)` to `(x1, y1)`, `w0` wide at its start and `w1` at its end, with round ends. */
function limb(c: PixelCanvas, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, paint: Paint): void {
  const r = Math.max(w0, w1) / 2;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy || 1;
  for (let y = Math.floor((Math.min(y0, y1) - r) * U); y <= Math.ceil((Math.max(y0, y1) + r) * U); y++) {
    for (let x = Math.floor((Math.min(x0, x1) - r) * U); x <= Math.ceil((Math.max(x0, x1) + r) * U); x++) {
      const px = (x + 0.5) / U;
      const py = (y + 0.5) / U;
      const s = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len2));
      const rad = (w0 + (w1 - w0) * s) / 2;
      const ex = px - (x0 + dx * s);
      const ey = py - (y0 + dy * s);
      const d2 = (ex * ex + ey * ey) / (rad * rad);
      if (d2 > 1) continue;
      c.set(x, y, paint(x, y, -(0.5 * ex + 0.72 * ey) / rad * 0.9 - 0.35 * d2 * d2));
    }
  }
}

/** A polygon (units), lit across its box. */
function poly(c: PixelCanvas, points: readonly (readonly [number, number])[], paint: Paint): void {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [mx, my, hw, hh] = [(minX + maxX) / 2, (minY + maxY) / 2, (maxX - minX) / 2 || 1, (maxY - minY) / 2 || 1];
  for (let y = Math.floor(minY * U); y <= Math.ceil(maxY * U); y++) {
    for (let x = Math.floor(minX * U); x <= Math.ceil(maxX * U); x++) {
      const px = (x + 0.5) / U;
      const py = (y + 0.5) / U;
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) c.set(x, y, paint(x, y, -(0.5 * (px - mx)) / hw - (0.72 * (py - my)) / hh));
    }
  }
}

/** A sprite built part by part, back to front: each part on a layer of its own, outlined, then laid over the rest. */
class Figure {
  public readonly canvas: PixelCanvas;

  constructor(
    public readonly width: number,
    public readonly height: number,
  ) {
    this.canvas = new PixelCanvas(width, height);
  }

  public part(line: number | null, draw: (c: PixelCanvas) => void): void {
    const layer = new PixelCanvas(this.width, this.height);
    draw(layer);
    if (line !== null) layer.outline(line);
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) if (layer.filled(x, y)) this.canvas.set(x, y, layer.get(x, y));
  }

  /** The dark contour round the whole animal, as round the crops. */
  public finish(): void {
    this.canvas.outline(PIXEL_OUTLINE);
  }
}

function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise, 0..1. */
function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hash2(ix, iy, seed) * (1 - sx) + hash2(ix + 1, iy, seed) * sx;
  const bottom = hash2(ix, iy + 1, seed) * (1 - sx) + hash2(ix + 1, iy + 1, seed) * sx;
  return top * (1 - sy) + bottom * sy;
}

/** An eye at `(x, y)` units: dark with a glint at the upper left, or with an iris and a slot pupil (sheep); shut, a lash. */
function eye(c: PixelCanvas, x: number, y: number, r: number, shut: boolean, iris?: number): void {
  const cx = x * U;
  const cy = y * U;
  const rad = r * U;
  if (shut) {
    for (let i = -Math.round(rad); i <= Math.round(rad); i++) {
      const sag = Math.round((1 - (i / rad) ** 2) * rad * 0.45);
      c.set(Math.round(cx + i), Math.round(cy + sag), EYE);
      c.set(Math.round(cx + i), Math.round(cy + sag) + 1, EYE);
    }
    return;
  }
  for (let j = -Math.ceil(rad); j <= Math.ceil(rad); j++) {
    for (let i = -Math.ceil(rad); i <= Math.ceil(rad); i++) {
      if (i * i + j * j > rad * rad) continue;
      const pupil = iris === undefined || (Math.abs(j) <= Math.max(0.6, rad * 0.22) && Math.abs(i) <= rad * 0.75);
      c.set(Math.round(cx + i), Math.round(cy + j), pupil ? EYE : iris);
    }
  }
  const g = Math.round(rad * 0.4);
  c.set(Math.round(cx - g), Math.round(cy - g), GLINT);
  if (rad >= 3) c.set(Math.round(cx - g) + 1, Math.round(cy - g), GLINT);
}

/** A line of single texels between two points (units), for a mouth or a split. */
function stroke(c: PixelCanvas, x0: number, y0: number, x1: number, y1: number, color: number): void {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * U));
  for (let i = 0; i <= steps; i++) c.set(Math.round((x0 + ((x1 - x0) * i) / steps) * U), Math.round((y0 + ((y1 - y0) * i) / steps) * U), color);
}

function bodyColor(color: number, pose: Pose): number {
  return pose.sick ? lerpColor(color, SICK_TINT, 0.4) : color;
}

/** A red accent is a comb (chicken); any other accent colours the head and the bird gets a flat bill (duck). */
function hasComb(accent: number): boolean {
  const r = (accent >> 16) & 0xff;
  const g = (accent >> 8) & 0xff;
  const b = accent & 0xff;
  return r > 150 && r > g * 1.6 && r > b * 1.6;
}

// ---------------------------------------------------------------------------------------------------------------------
// Birds: a hen with a comb, wattle, scalloped feathers and a fan of tail feathers; a duck with a sleek head and a bill.

function paintBird(look: AnimalLook, pose: Pose): PaintedSprite {
  const fig = new Figure(Math.round(18 * U), Math.round(17 * U));
  const accentColor = parseColor(look.accent, 0xd4262c);
  const hen = hasComb(accentColor);
  const body = tonesOf(bodyColor(parseColor(look.color, 0xf4efe2), pose));
  const head = hen ? body : tonesOf(bodyColor(accentColor, pose));
  const accent = tonesOf(bodyColor(accentColor, pose));
  const detail = tonesOf(parseColor(look.detail, 0xe8a33a));
  const feet = 15;
  const lying = pose.lying;
  const cx = 8;
  const cy = lying ? 12.2 : (hen ? 9 : 9.6) + pose.dy;
  const rx = hen ? (lying ? 5.6 : 5) : lying ? 6 : 5.6;
  const ry = hen ? (lying ? 3 : 3.7) : lying ? 2.8 : 3.1;
  let hx = hen ? 12.6 : 13;
  let hy = (hen ? 5 : 5.4) + pose.dy + pose.headDy;
  if (lying) {
    hx = 11.8;
    hy = 9.4 + pose.dy;
  } else if (pose.head === 'down') {
    hx = hen ? 13.8 : 13.2;
    hy = 10.6 + pose.dy + pose.headDy;
  } else if (pose.head === 'low') {
    hx = 13;
    hy = 7.2 + pose.dy;
  }

  // Legs, the far one a shade darker: scaly shanks and three toes on the hen, webbed feet on the duck.
  if (!lying) {
    const spread = [0, 1, 0, -1][pose.legs] * 0.8;
    const legs = [
      { x: 9 + spread, lift: pose.legs === 3 ? 0.8 : 0, bias: -0.25 },
      { x: 7 - spread, lift: pose.legs === 1 ? 0.8 : 0, bias: 0 },
    ];
    for (const leg of legs) {
      const foot = feet - leg.lift;
      const paint: Paint = (x, y, v) => pick(detail, v + leg.bias - (y % 4 === 0 ? 0.25 : 0), x, y);
      fig.part(detail.line, (c) => {
        limb(c, leg.x, cy + ry * 0.5, leg.x + 0.1, foot - 0.3, 0.8, 0.6, paint);
        if (hen) {
          limb(c, leg.x + 0.1, foot - 0.3, leg.x + 1.8, foot, 0.5, 0.35, paint);
          limb(c, leg.x + 0.1, foot - 0.3, leg.x + 1.1, foot + 0.25, 0.5, 0.35, paint);
          limb(c, leg.x + 0.1, foot - 0.3, leg.x - 0.8, foot - 0.05, 0.45, 0.3, paint);
        } else {
          poly(c, [[leg.x - 0.3, foot - 0.5], [leg.x + 2.1, foot - 0.15], [leg.x + 1.9, foot + 0.35], [leg.x - 0.4, foot + 0.2]], toned(detail, leg.bias));
        }
      });
    }
  }

  // Tail: a fan of long feathers on the hen, a short upturned point on the duck.
  if (hen) {
    for (const [tx, ty, w, bias] of [
      [1.8, cy - 4.8, 1.6, -0.3],
      [1.0, cy - 3.2, 1.8, -0.15],
      [1.3, cy - 1.5, 1.5, -0.05],
    ] as const) {
      fig.part(body.line, (c) => limb(c, 4.6, cy - 0.9, tx, ty, w, 0.45, toned(body, bias)));
    }
  } else {
    fig.part(body.line, (c) => limb(c, 3.4, cy - 0.2, 1.4, cy - 1.7, 2.1, 0.5, toned(body, -0.05)));
  }

  // Body, with the neck grown out of it: scalloped feathers on the back and flank, a smooth breast.
  const bodyPaint: Paint = (x, y, v) => {
    const lx = x / U - cx;
    const ly = y / U - cy;
    if (hen && lx < rx * 0.4) v -= scallop(lx, ly, 1.5, 1.05);
    return pick(body, v, x, y);
  };
  fig.part(body.line, (c) => {
    ellipse(c, cx, cy, rx, ry, bodyPaint);
    if (hen) {
      limb(c, cx + rx * 0.55, cy - ry * 0.45, hx - 0.3, hy + 0.6, 3.3, 2.5, toned(body, 0.05));
    } else {
      limb(c, cx + rx * 0.6, cy - ry * 0.35, (cx + rx * 0.6 + hx) / 2, (cy - ry * 0.35 + hy) / 2 + 0.3, 2.6, 2.2, toned(body, 0.05));
    }
  });

  // Folded wing: rows of coverts at the front, long primaries running back to a point.
  const wcx = cx - 0.9;
  const wcy = cy + 0.15;
  const wrx = rx * 0.66;
  const wry = ry * 0.58;
  const wingPaint: Paint = (x, y, v) => {
    const lx = x / U - wcx;
    const ly = y / U - wcy;
    if (lx < -wrx * 0.15) {
      const k = ly - lx * 0.35;
      if ((((k % 0.9) + 0.9) % 0.9) < 0.2) v -= 0.35;
    } else {
      v -= scallop(lx, ly, 1.0, 0.7);
    }
    return pick(body, v - 0.08, x, y);
  };
  fig.part(body.line, (c) => {
    ellipse(c, wcx, wcy, wrx, wry, wingPaint);
    limb(c, wcx - wrx * 0.5, wcy + 0.2, wcx - wrx - 0.8, wcy - 0.3, 1.6, 0.45, wingPaint);
  });

  // Comb behind the head, so the head covers its foot.
  if (hen) {
    fig.part(accent.line, (c) => {
      ellipse(c, hx - 0.1, hy - 2.0, 1.7, 0.9, toned(accent));
      for (const [bx, by, r] of [
        [hx - 1.1, hy - 2.5, 0.8],
        [hx - 0.1, hy - 3.0, 0.95],
        [hx + 0.9, hy - 2.6, 0.8],
      ] as const) {
        ellipse(c, bx, by, r, r, toned(accent, 0.1));
      }
    });
  }

  // Head: round on the hen; on the duck sleek, with the upper neck in the head's colour and a sheen on the crown.
  fig.part(head.line, (c) => {
    if (hen) {
      ellipse(c, hx, hy, 2.4, 2.3, toned(head, 0.05));
      return;
    }
    const sheen: Paint = (x, y, v) => pick(head, v + (Math.abs(v - 0.3) < 0.1 ? 0.4 : 0), x, y);
    limb(c, (cx + rx * 0.6 + hx) / 2, (cy - ry * 0.35 + hy) / 2 + 0.3, hx - 0.4, hy + 0.6, 2.1, 1.9, sheen);
    blobs(c, [[hx, hy, 2.5, 2.2], [hx + 0.8, hy + 0.4, 1.6, 1.4]], sheen);
  });

  if (hen) {
    // Wattle under the beak.
    fig.part(accent.line, (c) => ellipse(c, hx + 1.2, hy + 2.2, 0.7, 1.05, toned(accent)));
    // Beak: a hooked upper half over the lower, split by the mouth.
    fig.part(detail.line, (c) => {
      const mouth = Math.round((hy + 0.1) * U);
      poly(c, [[hx + 1.9, hy - 0.85], [hx + 3.9, hy + 0.15], [hx + 1.9, hy + 0.9]], (x, y, v) => (y === mouth && x < (hx + 3.3) * U ? detail.deep : pick(detail, v + (y < mouth ? 0.15 : -0.1), x, y)));
    });
  } else {
    // Flat bill with a dark nail at the tip and the line of the mouth.
    fig.part(detail.line, (c) => {
      const mouth = Math.round((hy + 0.65) * U);
      limb(c, hx + 1.6, hy + 0.35, hx + 4.2, hy + 0.55, 1.6, 1.3, (x, y, v) => {
        if (x > (hx + 4.4) * U && y < mouth) return detail.deep;
        return y === mouth && x > (hx + 2.3) * U ? detail.deep : pick(detail, v + 0.05, x, y);
      });
    });
  }

  fig.finish();
  eye(fig.canvas, hx + 0.55, hy - 0.5, 0.42, pose.eyesShut);
  return { canvas: fig.canvas, anchor: { x: fig.width / 2, y: feet * U } };
}

/** How much darker the lower rim of a scale-shaped feather is at `(lx, ly)` units, in feathers `fw` by `fh` units. */
function scallop(lx: number, ly: number, fw: number, fh: number): number {
  const row = Math.floor(ly / fh);
  const u = ((((lx + (row & 1) * (fw / 2)) % fw) + fw) % fw) / fw;
  const w = (((ly % fh) + fh) % fh) / fh;
  const bottom = 0.45 + 0.5 * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
  return w > bottom - 0.22 && w <= bottom ? 0.45 : 0;
}

// ---------------------------------------------------------------------------------------------------------------------
// Four-legged animals: a cow, a pig and a sheep, from one painter with a branch for what is their own.

/** Proportions of a four-legged painter, in units. */
interface QuadShape {
  painter: 'cow' | 'pig' | 'sheep';
  width: number;
  height: number;
  body: { cx: number; cy: number; rx: number; ry: number };
  head: { cx: number; cy: number };
  /** Middles of the legs: the hind pair, then the fore pair; the second of each pair is the far one. */
  legsX: readonly number[];
  legTop: number;
  leg: { top: number; bottom: number };
  /** Where a near leg comes out of the body, as a share of its half-height below the middle. */
  hip: number;
  hoof: number;
  /** How far the head goes down to eat. */
  eatDrop: number;
}

const COW: QuadShape = {
  painter: 'cow',
  width: 32,
  height: 23,
  body: { cx: 14, cy: 11, rx: 10, ry: 5.5 },
  head: { cx: 25, cy: 8 },
  legsX: [7.5, 10.5, 18.5, 21.5],
  legTop: 14,
  leg: { top: 2.8, bottom: 2 },
  hip: 0.45,
  hoof: 0.9,
  eatDrop: 6,
};

const PIG: QuadShape = {
  painter: 'pig',
  width: 24,
  height: 17,
  body: { cx: 10.5, cy: 8.5, rx: 8, ry: 5 },
  head: { cx: 18, cy: 8 },
  legsX: [5.5, 8, 13.5, 16],
  legTop: 11.5,
  leg: { top: 2.6, bottom: 2.1 },
  hip: 0.5,
  hoof: 0.6,
  eatDrop: 4,
};

const SHEEP: QuadShape = {
  painter: 'sheep',
  width: 24,
  height: 19,
  body: { cx: 10.5, cy: 9.5, rx: 7, ry: 4.5 },
  head: { cx: 18.5, cy: 7 },
  legsX: [6.5, 8.5, 13.5, 15.5],
  legTop: 12.5,
  leg: { top: 1.2, bottom: 0.9 },
  hip: 0.85,
  hoof: 0.55,
  eatDrop: 5,
};

function paintQuadruped(look: AnimalLook, pose: Pose, shape: QuadShape, fleece = 1): PaintedSprite {
  const fig = new Figure(Math.round(shape.width * U), Math.round(shape.height * U));
  const feet = shape.height - 2;
  const coatColor = parseColor(look.color, 0xf0f0f0);
  const accentColor = parseColor(look.accent, 0x333333);
  const detailColor = parseColor(look.detail, 0xd09090);
  const sheep = shape.painter === 'sheep';
  const shorn = sheep && fleece < 0.15;
  const grow = sheep && !shorn ? fleece : 0;
  const coat = tonesOf(bodyColor(shorn ? detailColor : coatColor, pose));
  const accent = tonesOf(bodyColor(accentColor, pose));
  const detail = tonesOf(bodyColor(detailColor, pose));
  const hoof = tonesOf(shape.painter === 'pig' ? detailColor : sheep ? lerpColor(accentColor, 0x000000, 0.3) : HOOF);
  const rx = shape.body.rx + 2 * grow;
  const ry = shape.body.ry + 1.5 * grow;
  const cx = shape.body.cx;
  const drop = pose.lying ? feet + 0.2 - (shape.body.cy + ry) : 0;
  const by = shape.body.cy + pose.dy + drop;
  let hx = shape.head.cx;
  let hy = shape.head.cy + pose.dy + pose.headDy + drop;
  if (pose.head === 'down' && !pose.lying) {
    hx -= 1;
    hy += shape.eatDrop;
  } else if (pose.head === 'low') {
    hy += 2;
  }

  // Patches of the cow, fixed to its body so they move with it.
  const patchAt = (x: number, y: number): boolean => {
    const lx = x / U - cx;
    const ly = y / U - by;
    return noise(lx / 2.4 + 3.1, ly / 2 + 7.7, 5) * 0.75 + noise(lx / 0.9, ly / 0.9, 6) * 0.25 > 0.58;
  };
  const coatPaint: Paint = (x, y, v) => {
    if (shape.painter === 'cow' && patchAt(x, y)) return pick(accent, v, x, y);
    // Sparse bristles on the pig.
    if (shape.painter === 'pig' && hash2(x, y, 3) < 0.03) v -= 0.3;
    return pick(coat, v + (shape.painter === 'pig' ? 0.05 : 0), x, y);
  };
  // Wool in curls: each lit on its own, with dark crevices between them, under the light of the whole fleece.
  const woolPaint: Paint = (x, y, v) => {
    const lx = x / U - cx;
    const ly = y / U - by;
    const s = 1.35;
    const row = Math.round(ly / (s * 0.86));
    const off = (row & 1) * (s / 2);
    const col = Math.round((lx - off) / s);
    const dx = (lx - off - col * s) / (s * 0.55);
    const dy = (ly - row * s * 0.86) / (s * 0.55);
    const d2 = dx * dx + dy * dy;
    return pick(coat, v * 0.75 - (dx * 0.6 + dy * 0.8) * 0.3 - (d2 > 0.85 ? 0.35 : 0) + 0.1, x, y);
  };
  const skinPaint: Paint = (x, y, v) => pick(coat, v - (hash2(x, y, 9) < 0.06 ? 0.2 : 0), x, y);
  const bodyPaint = sheep ? (shorn ? skinPaint : woolPaint) : coatPaint;
  const legTones = sheep ? accent : coat;
  const legPaint = (bias: number): Paint => (shape.painter === 'cow' ? (x, y, v) => coatPaint(x, y, v + bias) : toned(legTones, bias));

  const leg = (i: number): void => {
    const x = shape.legsX[i];
    const far = i % 2 === 1;
    const bias = far ? -0.28 : 0;
    const hind = i < 2;
    fig.part(sheep ? accent.line : coat.line, (c) => {
      if (pose.lying) {
        // Folded under the body; only the fore legs show, tucked forward.
        if (hind) return;
        const ky = by + ry * 0.75;
        limb(c, x - 0.6, ky - 0.4, x + 1.6, ky + 0.3, shape.leg.top, shape.leg.bottom, legPaint(bias));
        ellipse(c, x + 1.9, ky + 0.35, shape.leg.bottom * 0.55, shape.leg.bottom * 0.5, toned(hoof, bias));
        return;
      }
      const step = [0, 1, 0, -1][pose.legs];
      const swing = (i === 0 || i === 3 ? step : -step) * 0.9;
      const lift = (pose.legs === 1 && (i === 0 || i === 3)) || (pose.legs === 3 && (i === 1 || i === 2)) ? 0.6 : 0;
      // A near leg comes out low on the body, so only its thigh shows over the belly.
      const top = far ? shape.legTop + pose.dy - 1 : Math.max(shape.legTop + pose.dy, by + ry * shape.hip);
      const foot = feet - lift;
      const fx = x + swing;
      const knee = { x: x + swing * 0.45 + (hind ? -0.35 : 0.15), y: top + (foot - top) * 0.5 };
      const mid = (shape.leg.top + shape.leg.bottom) / 2;
      limb(c, x, top, knee.x, knee.y, shape.leg.top, mid, legPaint(bias));
      limb(c, knee.x, knee.y, fx, foot - shape.hoof, mid, shape.leg.bottom, legPaint(bias));
      const w = shape.leg.bottom / 2;
      const split = Math.round(fx * U);
      poly(c, [[fx - w, foot - shape.hoof], [fx + w, foot - shape.hoof], [fx + w + 0.15, foot], [fx - w - 0.05, foot]], (px, py, v) => (px === split && py > (foot - shape.hoof * 0.6) * U ? hoof.deep : pick(hoof, v + bias, px, py)));
    });
  };

  // Far legs, behind everything else.
  leg(1);
  leg(3);

  if (shape.painter === 'cow') {
    // Tail hanging from the rump with a dark tuft, swishing as the cow nods.
    const sw = pose.headDy * 0.4;
    fig.part(coat.line, (c) => {
      limb(c, cx - rx * 0.9, by - ry * 0.55, cx - rx - 0.7, by + 0.8, 0.6, 0.5, toned(coat, -0.1));
      limb(c, cx - rx - 0.7, by + 0.8, cx - rx - 0.6 + sw, by + ry + (pose.lying ? -0.5 : 1), 0.5, 0.45, toned(coat, -0.1));
      ellipse(c, cx - rx - 0.6 + sw, by + ry + (pose.lying ? -0.1 : 1.4), 0.6, 1, toned(accent));
    });
    // Udder between the hind legs.
    if (!pose.lying) {
      fig.part(detail.line, (c) => {
        const ux = cx - rx * 0.35;
        const uy = by + ry * 0.82;
        ellipse(c, ux, uy, 1.9, 1.25, toned(detail));
        for (const tx of [ux - 0.9, ux + 0.1, ux + 0.9]) limb(c, tx, uy + 0.5, tx, uy + 1.5, 0.5, 0.4, toned(detail, -0.1));
      });
    }
  }

  // Body with the neck grown out of it: a barrel with hips and shoulders, or a fleece with curls round its edge.
  fig.part(coat.line, (c) => {
    const ovals: Oval[] = [[cx, by, rx, ry]];
    if (shape.painter === 'cow') ovals.push([cx - rx * 0.62, by - ry * 0.28, rx * 0.42, ry * 0.78], [cx + rx * 0.58, by - ry * 0.18, rx * 0.42, ry * 0.84]);
    if (shape.painter === 'pig') ovals.push([cx - rx * 0.55, by - ry * 0.08, rx * 0.5, ry * 0.95], [cx + rx * 0.5, by - ry * 0.05, rx * 0.52, ry * 0.96]);
    if (sheep && !shorn) {
      const curl = 0.9 + 0.7 * grow;
      for (let a = 0; a < 16; a++) {
        const angle = (a / 16) * Math.PI * 2;
        if (angle > Math.PI * 0.3 && angle < Math.PI * 0.7) continue;
        ovals.push([cx + Math.cos(angle) * rx * 0.93, by + Math.sin(angle) * ry * 0.9, curl, curl * 0.9]);
      }
    }
    if (shorn) ovals[0] = [cx, by, rx * 0.92, ry * 0.85];
    blobs(c, ovals, bodyPaint);
    const neckPaint = shape.painter === 'cow' ? coatPaint : bodyPaint;
    if (shape.painter === 'cow') {
      limb(c, cx + rx * 0.62, by - ry * 0.3, hx - 1.1, hy + 0.3, 5, 3.6, neckPaint);
      if (!pose.lying || pose.head !== 'down') ellipse(c, cx + rx * 0.85, by + ry * 0.25, 1.6, 1.9, neckPaint);
    } else if (sheep) {
      limb(c, cx + rx * 0.62, by - ry * 0.45, hx - 0.9, hy + 0.5, 3, 2.3, neckPaint);
    }
  });

  if (shape.painter === 'pig') {
    // A curly tail on the rump.
    fig.part(coat.line, (c) => {
      const ox = cx - rx - 0.2;
      const oy = by - ry * 0.5;
      let px = cx - rx + 0.4;
      let py = by - ry * 0.35;
      for (let i = 0; i <= 9; i++) {
        const angle = Math.PI * 0.2 + i * 0.75;
        const r = 0.85 - i * 0.05;
        const nx = ox + Math.cos(angle) * r;
        const ny = oy - Math.sin(angle) * r;
        limb(c, px, py, nx, ny, 0.5, 0.45, toned(accent, 0.1));
        [px, py] = [nx, ny];
      }
    });
  }

  // Near legs, over the belly.
  leg(0);
  leg(2);

  if (shape.painter === 'cow') {
    fig.part(coat.line, (c) => {
      // Ear with a pink inside, and horns, behind the head.
      limb(c, hx - 1.5, hy - 1.4, hx - 3.4, hy - 1, 1.6, 1, toned(coat, -0.05));
      limb(c, hx - 1.9, hy - 1.3, hx - 3, hy - 1.05, 0.7, 0.4, toned(detail));
    });
    fig.part(tonesOf(HORN).line, (c) => {
      limb(c, hx - 1, hy - 1.8, hx - 0.7, hy - 3.3, 1.3, 0.95, toned(tonesOf(HORN)));
      limb(c, hx - 0.7, hy - 3.3, hx + 0.1, hy - 3.9, 0.95, 0.55, toned(tonesOf(HORN), -0.15));
    });
    // Head: a long face, a dark patch round the eye, and a pink muzzle with a nostril and the mouth.
    const headPaint: Paint = (x, y, v) => {
      const ex = (x / U - (hx + 0.2)) / 1.7;
      const ey = (y / U - (hy - 0.6)) / 1.5;
      return ex * ex + ey * ey < 1 ? pick(accent, v, x, y) : pick(coat, v, x, y);
    };
    fig.part(coat.line, (c) => {
      ellipse(c, hx - 0.5, hy - 0.4, 2.7, 2.4, headPaint);
      limb(c, hx - 0.3, hy - 0.2, hx + 2.2, hy + 1, 3.8, 3, headPaint);
    });
    fig.part(detail.line, (c) => {
      ellipse(c, hx + 2.7, hy + 1.5, 1.55, 1.3, toned(detail, 0.05));
      ellipse(c, hx + 3.5, hy + 1.15, 0.22, 0.3, () => detail.deep);
      stroke(c, hx + 2.2, hy + 2.35, hx + 3.6, hy + 2.25, lerpColor(detail.deep, PIXEL_OUTLINE, 0.4));
    });
  } else if (shape.painter === 'pig') {
    // Far ear pricked up behind the head.
    fig.part(coat.line, (c) => poly(c, [[hx - 1.8, hy - 2.1], [hx - 0.3, hy - 2.7], [hx - 0.7, hy - 4]], toned(coat, -0.2)));
    // Head: a round face and jowl, and a snout ending in a flat disc with two nostrils.
    fig.part(coat.line, (c) => {
      blobs(c, [[hx - 0.7, hy + 0.1, 3.2, 3], [hx - 0.2, hy + 1.5, 2.6, 1.8]], coatPaint);
      limb(c, hx + 1.2, hy + 0.9, hx + 3, hy + 1, 2.6, 2.3, coatPaint);
      stroke(c, hx + 1.6, hy + 2.2, hx + 2.9, hy + 2.05, coat.deep);
    });
    fig.part(accent.line, (c) => {
      ellipse(c, hx + 3.25, hy + 1, 0.75, 1.25, toned(accent, 0.15));
      for (const ny of [hy + 0.6, hy + 1.4]) ellipse(c, hx + 3.4, ny, 0.18, 0.28, () => hoof.deep);
    });
    // Near ear flopping forward over the brow.
    fig.part(accent.line, (c) =>
      poly(c, [[hx - 1.6, hy - 2], [hx + 0.4, hy - 2.7], [hx + 1.8, hy - 0.9], [hx + 0.6, hy - 0.6]], (x, y, v) => pick(accent, v + 0.1 - (y > (hy - 1.2) * U ? 0.2 : 0), x, y)),
    );
  } else {
    // Sheep: a dark face, an ear sticking out sideways, and a cap of curls once the wool grows.
    fig.part(accent.line, (c) => {
      ellipse(c, hx - 0.4, hy - 0.5, 1.7, 1.6, toned(accent));
      limb(c, hx - 0.6, hy - 0.7, hx + 1.3, hy + 1.3, 3.4, 2.2, toned(accent));
    });
    fig.part(accent.line, (c) => limb(c, hx - 1, hy - 0.9, hx - 2.9, hy - 0.2, 1.2, 0.75, toned(accent, -0.08)));
    if (grow > 0.25) {
      fig.part(coat.line, (c) => blobs(c, [[hx - 0.9, hy - 1.9, 0.95, 0.85], [hx - 0.1, hy - 2.2, 0.85, 0.8], [hx - 1.7, hy - 1.4, 0.8, 0.8]], woolPaint));
    }
  }

  fig.finish();
  const iris = sheep ? SHEEP_EYE : undefined;
  const at = { cow: [hx + 0.3, hy - 0.6, 0.45], pig: [hx + 0.1, hy + 0.35, 0.36], sheep: [hx + 0.3, hy - 0.3, 0.42] }[shape.painter];
  eye(fig.canvas, at[0], at[1], at[2], pose.eyesShut, iris);
  return { canvas: fig.canvas, anchor: { x: fig.width / 2, y: feet * U } };
}

// ---------------------------------------------------------------------------------------------------------------------

/** The little picture over an animal whose product is ready, and on the signs. */
export type PenIcon = 'sick' | 'hungry' | 'dirty' | 'ready';

/** A 9 × 9 icon of a pen's sign. */
export function paintPenIcon(icon: PenIcon): PaintedSprite {
  const canvas = new PixelCanvas(9, 9);
  switch (icon) {
    case 'sick':
      canvas.fillEllipse(4.5, 4.5, 4.4, 4.4, 0xffffff);
      rect(canvas, 3, 1, 3, 7, 0xd4262c);
      rect(canvas, 1, 3, 7, 3, 0xd4262c);
      break;
    case 'hungry':
      canvas.fillEllipse(4.5, 5.5, 4.2, 2.8, 0x8f5f24);
      rect(canvas, 1, 2, 7, 3, 0xe3b54a);
      break;
    case 'dirty':
      canvas.fillEllipse(4.5, 5, 3.6, 2.6, 0x6b4425);
      canvas.fillEllipse(2, 2, 1.2, 1.2, 0x6b4425);
      canvas.fillEllipse(7, 2.5, 1, 1, 0x6b4425);
      break;
    case 'ready':
      for (const [x, y] of [[4, 0], [4, 1], [3, 2], [4, 2], [5, 2], [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [2, 5], [3, 5], [5, 5], [6, 5], [1, 6], [2, 6], [6, 6], [7, 6], [1, 7], [7, 7]] as const) {
        canvas.set(x, y, 0xffd23f);
      }
      break;
  }
  canvas.outline(PIXEL_OUTLINE);
  return { canvas, anchor: { x: 4.5, y: 9 } };
}
