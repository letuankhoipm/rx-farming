import { SeafoodAnimation, SeafoodSpecies, ShellShape } from '@aquaculture/index';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { PIXEL_OUTLINE } from '@render/assets/pixel-palette';
import { lerpColor } from '@render/util/color.func';

/** Size of one sprite in art pixels; every painter draws a grown animal facing right inside it. */
export const SPRITE_W = 24;
export const SPRITE_H = 16;

const WHITE = 0xffffff;
const BLACK = 0x000000;
const SICK = 0x8fae6a;
const GHOST = 0xe4eef2;
const EMPTY = -1;

/** One frame of one animal. `phase` (0 or 1) is the half of the animation cycle. */
export interface SpriteFrame {
  animation: SeafoodAnimation;
  phase: 0 | 1;
  /** Crabs: draws the right claw lost. */
  clawless?: boolean;
}

interface Tones {
  mid: number;
  light: number;
  shadow: number;
  accent: number;
  dark: number;
}

/** Where a painter draws: the canvas, the x offset (the molt ghost is the same animal, shifted) and the frame. */
interface Brush {
  pc: PixelCanvas;
  dx: number;
  frame: SpriteFrame;
  tones: Tones;
}

type Painter = (brush: Brush, shell?: ShellShape) => void;

export function hexColor(hex: string): number {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return Number.isFinite(value) ? value : 0x888888;
}

function tonesOf(species: SeafoodSpecies, frame: SpriteFrame, base?: number): Tones {
  let mid = base ?? hexColor(species.visual.color);
  let accent = base ?? hexColor(species.visual.accent);
  if (frame.animation === 'sick') {
    mid = lerpColor(mid, SICK, 0.45);
    accent = lerpColor(accent, SICK, 0.45);
  }
  // Just out of the old shell: paler and softer.
  if (frame.animation === 'molting' && base === undefined) {
    mid = lerpColor(mid, WHITE, 0.35);
    accent = lerpColor(accent, WHITE, 0.3);
  }
  return { mid, light: lerpColor(mid, WHITE, 0.35), shadow: lerpColor(mid, BLACK, 0.3), accent, dark: lerpColor(accent, BLACK, 0.35) };
}

// ------------------------------------------------------------ painters

/** A curled body of segments, a tail fan, a head with a rostrum, legs and long antennae. */
const paintShrimp: Painter = ({ pc, dx, frame, tones }) => {
  const moving = frame.animation === 'moving';
  const curl = moving ? (frame.phase ? 3 : 1) : frame.animation === 'eating' ? 1 : frame.animation === 'sick' ? 2 : 0;
  const droop = frame.animation === 'sick' ? 1 : 0;
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    const x = 5 + t * 11 + dx;
    const y = 9 - 3 * Math.sin(Math.PI * t) + (1 - t) * (1 - t) * curl + droop * t;
    const r = 1.9 + 1.6 * t;
    pc.fillEllipse(x, y, r, r * 0.95, tones.mid);
  }
  pc.fillEllipse(18 + dx, 7.5 + droop, 4, 3, tones.mid);
  pc.fillEllipse(3 + dx, 8 + curl, 2, 3, tones.accent);
  pc.shadeEdges(tones.mid, tones.light, tones.shadow);
  pc.outline(PIXEL_OUTLINE);
  pc.line(20 + dx, 6 + droop, 23 + dx, 5 + droop, 1, 1, tones.dark);
  const reach = frame.animation === 'eating' ? 10 : frame.phase ? 1 : 2;
  pc.line(20 + dx, 6 + droop, 23 + dx, reach, 1, 1, tones.dark);
  for (let leg = 0; leg < 4; leg++) {
    const x = 11 + leg * 2 + dx;
    const swing = moving && (leg + frame.phase) % 2 === 0 ? 1 : 0;
    pc.line(x, 10, x - swing, 12, 1, 1, tones.dark);
  }
  pc.set(18 + dx, 6 + droop, PIXEL_OUTLINE);
};

/** A wide shell, two claws (one lost when `clawless`), three legs a side and eyes on stalks. */
const paintCrab: Painter = ({ pc, dx, frame, tones }) => {
  const eating = frame.animation === 'eating';
  const sick = frame.animation === 'sick';
  const clawY = eating ? 4 : sick ? 9 : 6 - frame.phase;
  const clawX = eating ? 5 : 3;
  pc.fillEllipse(12 + dx, 9 + (sick ? 1 : 0), 7, 4.5, tones.mid);
  pc.line(6 + dx, 8, clawX + 1 + dx, clawY + 1, 2, 2, tones.mid);
  pc.fillEllipse(clawX + dx, clawY, 2.5, 2, tones.accent);
  if (frame.clawless) {
    pc.fillEllipse(19 + dx, 8, 1, 1, tones.mid);
  } else {
    pc.line(18 + dx, 8, 24 - clawX - 1 + dx, clawY + 1, 2, 2, tones.mid);
    pc.fillEllipse(24 - clawX + dx, clawY, 2.5, 2, tones.accent);
  }
  pc.shadeEdges(tones.mid, tones.light, tones.shadow);
  pc.outline(PIXEL_OUTLINE);
  for (let leg = 0; leg < 3; leg++) {
    const lift = frame.animation === 'moving' && (leg + frame.phase) % 2 === 0 ? -1 : 0;
    pc.line(7 - leg + dx, 11, 3 - leg * 1.5 + dx, 13 + leg + lift, 1, 1, PIXEL_OUTLINE);
    pc.line(17 + leg + dx, 11, 21 + leg * 1.5 + dx, 13 + leg - lift, 1, 1, PIXEL_OUTLINE);
  }
  pc.set(12 + dx, 11, tones.accent);
  pc.set(10 + dx, 8, tones.accent);
  pc.set(14 + dx, 8, tones.accent);
  for (const x of [10, 14]) {
    pc.set(x + dx, 4, PIXEL_OUTLINE);
    pc.set(x + dx, 3, WHITE);
  }
};

/** A body with a lighter belly, a tail that beats, a dorsal fin and an eye. */
const paintFish: Painter = ({ pc, dx, frame, tones }) => {
  const beat = frame.animation === 'moving' ? (frame.phase ? 1 : -1) : 0;
  const tilt = frame.animation === 'sick' ? 1 : 0;
  pc.fillEllipse(12 + dx, 4 + tilt, 3, 1.6, tones.accent);
  pc.fillEllipse(3 + dx, 8 + beat, 2.2, 3.5, tones.accent);
  pc.fillEllipse(12 + dx, 8 + tilt, 8, 4, (_nx, ny) => (ny > 0.35 ? tones.light : tones.mid));
  pc.shadeEdges(tones.mid, tones.light, tones.shadow);
  pc.outline(PIXEL_OUTLINE);
  pc.line(9 + dx, 7 + tilt, 11 + dx, 10 + tilt, 1, 1, tones.accent);
  pc.set(17 + dx, 7 + tilt, PIXEL_OUTLINE);
  pc.set(16 + dx, 7 + tilt, WHITE);
  if (frame.animation === 'eating' && frame.phase) pc.set(20 + dx, 9 + tilt, PIXEL_OUTLINE);
};

/** A long mantle with fins, a head with a big eye and arms that trail and wave. */
const paintSquid: Painter = ({ pc, dx, frame, tones }) => {
  const squeeze = frame.animation === 'moving' && frame.phase ? 0.8 : 1;
  pc.fillEllipse(3 + dx, 8, 1.6, 4 * squeeze, tones.accent);
  pc.fillEllipse(9 + dx, 8, 6.5, 3 * squeeze, tones.mid);
  pc.fillEllipse(15.5 + dx, 8, 2.2, 2.6, tones.mid);
  pc.shadeEdges(tones.mid, tones.light, tones.shadow);
  pc.outline(PIXEL_OUTLINE);
  const wave = frame.phase ? 1 : -1;
  const spread = frame.animation === 'eating' ? 2 : frame.animation === 'moving' ? 0 : 1;
  for (let arm = 0; arm < 4; arm++) {
    const y = 6.5 + arm;
    pc.line(17 + dx, y, 23 + dx, y + (arm - 1.5) * spread + (arm % 2 ? wave : -wave), 1, 1, tones.dark);
  }
  pc.set(15 + dx, 7, PIXEL_OUTLINE);
  pc.set(16 + dx, 7, WHITE);
};

/** Clams and oysters open a little to feed; a snail's shell rides on its foot. */
const paintShell: Painter = ({ pc, dx, frame, tones }, shell = 'clam') => {
  const open = frame.animation === 'eating' || (frame.animation === 'moving' && frame.phase === 1);
  if (shell === 'spiral') {
    const stretch = frame.animation === 'moving' ? frame.phase : 0;
    pc.fillEllipse(13 + dx + stretch, 13, 8 + stretch, 1.6, tones.light);
    pc.fillEllipse(11 + dx, 8, 6, 5, tones.mid);
    pc.shadeEdges(tones.mid, tones.light, tones.shadow);
    pc.outline(PIXEL_OUTLINE);
    for (const [rx, ry] of [[4, 3.2], [2, 1.6]]) {
      for (let a = 0; a < 24; a++) {
        const angle = (a / 24) * Math.PI * 2;
        pc.set(Math.round(11 + dx + Math.cos(angle) * rx), Math.round(8 + Math.sin(angle) * ry), tones.accent);
      }
    }
    if (frame.animation !== 'sick') {
      pc.line(20 + dx + stretch, 12, 22 + dx + stretch, 9, 1, 1, PIXEL_OUTLINE);
    }
    return;
  }
  if (shell === 'oyster') {
    pc.fillEllipse(10 + dx, 10, 7, 4, tones.mid);
    pc.fillEllipse(15 + dx, 9, 5, 4, tones.mid);
    pc.fillEllipse(8 + dx, 12, 4, 3, tones.mid);
  } else {
    pc.fillEllipse(12 + dx, 10, 8, 5, tones.mid);
  }
  pc.shadeEdges(tones.mid, tones.light, tones.shadow);
  pc.outline(PIXEL_OUTLINE);
  for (let ridge = -2; ridge <= 2; ridge++) {
    pc.line(12 + dx, 14, 12 + dx + ridge * 3, 7, 1, 1, tones.accent);
  }
  if (open) pc.line(6 + dx, 11, 18 + dx, 11, 1, 1, PIXEL_OUTLINE);
};

const PAINTERS: Record<SeafoodSpecies['visual']['painter'], Painter> = {
  shrimp: paintShrimp,
  crab: paintCrab,
  fish: paintFish,
  squid: paintSquid,
  shell: paintShell,
};

/**
 * Paints one frame of a species from its data (painter, colours, shell). A molting crustacean is drawn pale, with the
 * old shell it is crawling out of left behind it.
 */
export function paintSeafood(species: SeafoodSpecies, frame: SpriteFrame): PixelCanvas {
  const painter = PAINTERS[species.visual.painter] ?? paintFish;
  const pc = new PixelCanvas(SPRITE_W, SPRITE_H);
  painter({ pc, dx: 0, frame, tones: tonesOf(species, frame) }, species.visual.shell);
  if (frame.animation === 'molting') {
    const ghost = new PixelCanvas(SPRITE_W, SPRITE_H);
    painter({ pc: ghost, dx: -3, frame: { ...frame, animation: 'idle' }, tones: tonesOf(species, frame, GHOST) }, species.visual.shell);
    pc.underlay(ghost);
  }
  return pc;
}

function toCanvas(pc: PixelCanvas): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = pc.width;
  canvas.height = pc.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  for (let y = 0; y < pc.height; y++) {
    let x = 0;
    while (x < pc.width) {
      const color = pc.get(x, y);
      if (color === EMPTY) {
        x++;
        continue;
      }
      let end = x + 1;
      while (end < pc.width && pc.get(end, y) === color) end++;
      ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
      ctx.fillRect(x, y, end - x, 1);
      x = end;
    }
  }
  return canvas;
}

const CANVASES = new Map<string, HTMLCanvasElement>();
const ICONS = new Map<string, string>();

/** A frame as a small canvas, painted once per species and frame. */
export function seafoodSprite(species: SeafoodSpecies, frame: SpriteFrame): HTMLCanvasElement {
  const key = `${species.id}|${frame.animation}|${frame.phase}|${frame.clawless ? 1 : 0}`;
  let canvas = CANVASES.get(key);
  if (!canvas) {
    canvas = toCanvas(paintSeafood(species, frame));
    CANVASES.set(key, canvas);
  }
  return canvas;
}

/** The species at rest as an image address, for `<img>` icons. */
export function seafoodIcon(species: SeafoodSpecies): string {
  let url = ICONS.get(species.id);
  if (!url) {
    url = seafoodSprite(species, { animation: 'idle', phase: 0 }).toDataURL();
    ICONS.set(species.id, url);
  }
  return url;
}
