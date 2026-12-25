import { PaintedSprite } from '@game-core/structures/house-painter';
import { AnimalAnimation, AnimalPainter } from '@livestock/model/livestock.types';
import { PixelCanvas, PixelShader } from '../assets/pixel-canvas';
import { PIXEL_OUTLINE } from '../assets/pixel-palette';
import { lerpColor } from '../util/color.func';
import { AnimalLook } from './pen-view';

/** Frames each animation steps through. */
export const ANIMAL_FRAME_COUNTS: Readonly<Record<AnimalAnimation, number>> = { idle: 2, walk: 4, eat: 2, sleep: 2, sick: 2, ready: 2 };

/** How long one frame of each animation shows, in ms. */
export const ANIMAL_FRAME_MS: Readonly<Record<AnimalAnimation, number>> = { idle: 700, walk: 160, eat: 260, sleep: 1200, sick: 900, ready: 700 };

const SICK_TINT = 0x9cc79a;
const HORN = 0xe8dcc0;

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

/** Light from the upper left: lighter there, darker at the lower right. */
function shaded(color: number): PixelShader {
  const light = lerpColor(color, 0xffffff, 0.35);
  const dark = lerpColor(color, 0x000000, 0.22);
  return (nx, ny) => (nx + ny < -0.75 ? light : nx + ny > 0.8 ? dark : color);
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
 * One frame of an animal, in the pixel art of the crops and trees (light from the upper left, dark outline), facing
 * right; the renderer flips it to face left. The anchor is the middle of its feet. No Pixi: the renderer bakes it.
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

function bodyColor(color: number, pose: Pose): number {
  return pose.sick ? lerpColor(color, SICK_TINT, 0.4) : color;
}

function eye(canvas: PixelCanvas, x: number, y: number, shut: boolean): void {
  const ex = Math.round(x);
  const ey = Math.round(y);
  if (shut) {
    canvas.set(ex - 1, ey, PIXEL_OUTLINE);
    canvas.set(ex, ey, PIXEL_OUTLINE);
  } else {
    canvas.set(ex, ey, PIXEL_OUTLINE);
  }
}

/** A red accent is a comb (chicken); any other accent colours the head and the bird gets a flat bill (duck). */
function hasComb(accent: number): boolean {
  const r = (accent >> 16) & 0xff;
  const g = (accent >> 8) & 0xff;
  const b = accent & 0xff;
  return r > 150 && r > g * 1.6 && r > b * 1.6;
}

function paintBird(look: AnimalLook, pose: Pose): PaintedSprite {
  const W = 18;
  const H = 17;
  const canvas = new PixelCanvas(W, H);
  const body = bodyColor(parseColor(look.color, 0xf4efe2), pose);
  const accent = parseColor(look.accent, 0xd4262c);
  const detail = parseColor(look.detail, 0xe8a33a);
  const comb = hasComb(accent);
  const headColor = comb ? body : bodyColor(accent, pose);
  const feet = H - 2;

  const bodyY = pose.lying ? 12 : 9 + pose.dy;
  canvas.fillEllipse(3.6, bodyY - 2, 2, 2.2, shaded(lerpColor(body, 0x000000, 0.08)));
  canvas.fillEllipse(8, bodyY, pose.lying ? 5.6 : 5, pose.lying ? 3 : 3.6, shaded(body));
  let hx = 12.5;
  let hy = 5 + pose.dy + pose.headDy;
  if (pose.lying) {
    hx = 11.5;
    hy = 9 + pose.dy;
  } else if (pose.head === 'down') {
    hx = 14;
    hy = 10 + pose.dy + pose.headDy;
    canvas.line(11, bodyY - 1, 13, hy - 1, 2, 2, body);
  } else if (pose.head === 'low') {
    hx = 13;
    hy = 7 + pose.dy;
  }
  canvas.fillEllipse(hx, hy, 2.6, 2.6, shaded(headColor));
  canvas.fillEllipse(7.4, bodyY + 0.2, 2.8, 1.8, lerpColor(body, 0x000000, 0.14));
  canvas.outline(PIXEL_OUTLINE);

  const bx = Math.round(hx);
  const by = Math.round(hy);
  if (comb) {
    canvas.set(bx - 1, by - 3, accent);
    canvas.set(bx, by - 3, accent);
    canvas.set(bx, by - 4, accent);
    canvas.set(bx + 1, by - 3, accent);
    canvas.set(bx + 2, by + 2, accent);
    canvas.set(bx + 3, by, detail);
    canvas.set(bx + 3, by + 1, detail);
    canvas.set(bx + 4, by, detail);
  } else {
    rect(canvas, bx + 2, by, 3, 2, detail);
  }
  eye(canvas, hx + 0.6, hy - 0.6, pose.eyesShut);
  if (!pose.lying) {
    const spread = [0, 1, 0, -1][pose.legs];
    const top = Math.round(bodyY + 3);
    for (const [x, lift] of [
      [7 - spread, pose.legs === 1 ? 1 : 0],
      [9 + spread, pose.legs === 3 ? 1 : 0],
    ] as const) {
      for (let y = top; y <= feet - lift; y++) canvas.set(x, y, detail);
      canvas.set(x + 1, feet - lift, detail);
    }
  }
  return { canvas, anchor: { x: W / 2, y: feet } };
}

/** Proportions of a four-legged painter, in pixels of its canvas. */
interface QuadShape {
  painter: 'cow' | 'pig' | 'sheep';
  width: number;
  height: number;
  body: { cx: number; cy: number; rx: number; ry: number };
  head: { cx: number; cy: number; rx: number; ry: number };
  legsX: readonly number[];
  legTop: number;
  legWidth: number;
  /** How far the head goes down to eat. */
  eatDrop: number;
}

const COW: QuadShape = {
  painter: 'cow',
  width: 32,
  height: 23,
  body: { cx: 14, cy: 11, rx: 10, ry: 5.5 },
  head: { cx: 25, cy: 8, rx: 3.8, ry: 3.3 },
  legsX: [6, 10, 17, 21],
  legTop: 14,
  legWidth: 3,
  eatDrop: 6,
};

const PIG: QuadShape = {
  painter: 'pig',
  width: 24,
  height: 17,
  body: { cx: 10.5, cy: 8.5, rx: 8, ry: 5 },
  head: { cx: 18, cy: 8, rx: 3.4, ry: 3.2 },
  legsX: [4, 7, 12, 15],
  legTop: 12,
  legWidth: 3,
  eatDrop: 4,
};

const SHEEP: QuadShape = {
  painter: 'sheep',
  width: 24,
  height: 19,
  body: { cx: 10.5, cy: 9.5, rx: 7, ry: 4.5 },
  head: { cx: 18.5, cy: 7, rx: 2.6, ry: 3 },
  legsX: [6, 8, 13, 15],
  legTop: 13,
  legWidth: 1,
  eatDrop: 5,
};

function paintQuadruped(look: AnimalLook, pose: Pose, shape: QuadShape, fleece = 1): PaintedSprite {
  const { width: W, height: H } = shape;
  const canvas = new PixelCanvas(W, H);
  const feet = H - 2;
  const coat = parseColor(look.color, 0xf0f0f0);
  const accent = parseColor(look.accent, 0x333333);
  const detail = parseColor(look.detail, 0xd09090);
  const legLength = feet - shape.legTop;
  const drop = pose.lying ? legLength - 1 : 0;
  const shorn = shape.painter === 'sheep' && fleece < 0.15;
  const body = bodyColor(shorn ? detail : coat, pose);
  const by = shape.body.cy + pose.dy + drop;
  const grow = shape.painter === 'sheep' && !shorn ? fleece : 0;
  const rx = shape.body.rx + 2 * grow;
  const ry = shape.body.ry + 1.5 * grow;

  // Legs first, so the body overlaps their tops; three pixels wide keeps a coloured middle under the outline.
  if (!pose.lying && shape.legWidth > 1) {
    const step = [0, 1, 0, -1][pose.legs];
    shape.legsX.forEach((x, i) => {
      const swing = i % 2 === 0 ? step : -step;
      const lift = (pose.legs === 1 && i % 2 === 0) || (pose.legs === 3 && i % 2 === 1) ? 1 : 0;
      rect(canvas, x + swing, shape.legTop + pose.dy, shape.legWidth, legLength - lift - pose.dy + 1, lerpColor(body, 0x000000, i < 2 ? 0.12 : 0));
    });
  }

  canvas.fillEllipse(shape.body.cx, by, rx, ry, shaded(body));
  if (grow > 0) {
    // Lumps of wool along the edge: more of them, and bigger, as the fleece grows.
    for (let a = 0; a < 8; a++) {
      const angle = (a / 8) * Math.PI * 2;
      canvas.fillEllipse(shape.body.cx + Math.cos(angle) * rx * 0.85, by + Math.sin(angle) * ry * 0.85, 1.4 + grow, 1.4 + grow, shaded(body));
    }
  }
  if (shape.painter === 'cow') {
    for (const [sx, sy, srx, sry] of [
      [10, -2, 3, 2],
      [17, 1, 2.5, 2],
      [13, 2.5, 2, 1.4],
    ] as const) {
      canvas.fillEllipse(sx, by + sy, srx, sry, (nx, ny) => lerpColor(accent, 0xffffff, nx + ny < -0.8 ? 0.15 : 0));
    }
  }

  let hx = shape.head.cx;
  let hy = shape.head.cy + pose.dy + pose.headDy + drop;
  if (pose.head === 'down' && !pose.lying) {
    hx -= 1;
    hy += shape.eatDrop;
    canvas.line(shape.body.cx + rx * 0.6, by - 1, hx - 1, hy - 1, 3, 3, body);
  } else if (pose.head === 'low') {
    hy += 2;
  }
  const headColor = shape.painter === 'sheep' ? bodyColor(accent, pose) : body;
  canvas.fillEllipse(hx, hy, shape.head.rx, shape.head.ry, shaded(headColor));
  if (shape.painter === 'cow') canvas.fillEllipse(hx + 2.4, hy + 1.4, 1.7, 1.4, detail);
  if (shape.painter === 'pig') {
    canvas.fillEllipse(hx + 3, hy + 0.6, 1.6, 1.6, accent);
    canvas.fillEllipse(hx - 1, hy - 3.2, 1.4, 1.6, accent);
  }
  canvas.outline(PIXEL_OUTLINE);

  const ex = Math.round(hx);
  const ey = Math.round(hy);
  if (shape.painter === 'cow') {
    canvas.set(ex - 1, ey - 4, HORN);
    canvas.set(ex, ey - 4, HORN);
    canvas.set(ex - 3, ey - 2, accent);
  }
  if (shape.painter === 'pig') {
    canvas.set(ex + 3, ey, PIXEL_OUTLINE);
    canvas.set(ex + 4, ey + 1, PIXEL_OUTLINE);
    const tail = Math.round(shape.body.cx - rx);
    canvas.set(tail, Math.round(by) - 2, accent);
    canvas.set(tail - 1, Math.round(by) - 3, accent);
    canvas.set(tail, Math.round(by) - 4, accent);
  }
  if (shape.painter === 'sheep') {
    canvas.set(ex - 2, ey - 2, accent);
    if (!pose.lying) {
      const step = [0, 1, 0, -1][pose.legs];
      shape.legsX.forEach((x, i) => {
        const swing = i % 2 === 0 ? step : -step;
        for (let y = Math.round(by + ry - 1); y <= feet; y++) canvas.set(x + swing, y, accent);
      });
    }
  }
  if (shape.painter === 'cow' && !pose.lying) {
    const tail = Math.round(shape.body.cx - rx);
    canvas.line(tail, by - 2, tail - 1, by + 4, 1, 1, PIXEL_OUTLINE);
  }
  eye(canvas, hx + 0.8, hy - 0.8, pose.eyesShut);
  return { canvas, anchor: { x: W / 2, y: feet } };
}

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
