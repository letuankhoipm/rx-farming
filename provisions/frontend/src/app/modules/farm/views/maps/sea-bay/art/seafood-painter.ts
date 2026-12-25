import { SeafoodAnimation, SeafoodPainter, SeafoodSpecies, SeafoodVisual } from '@aquaculture/index';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { PIXEL_OUTLINE } from '@render/assets/pixel-palette';
import { lerpColor } from '@render/util/color.func';

/** Size of one sprite in art pixels; every painter draws a grown animal facing right inside it. */
export const SPRITE_W = 24;
export const SPRITE_H = 16;

/**
 * Shrimp and crabs are painted larger and in more detail (antennae, rostrum, jointed legs, pincers), at 1.5 times the
 * size they used to be drawn in the Underwater View, which shows them at one art pixel per pixel so they stay sharp.
 */
const SPRITE_SIZES: Partial<Record<SeafoodPainter, { w: number; h: number }>> = {
  shrimp: { w: 33, h: 22 },
  crab: { w: 42, h: 28 },
};

/** Size in art pixels of the sprites of a species. */
export function spriteSize(species: SeafoodSpecies): { w: number; h: number } {
  return SPRITE_SIZES[species.visual.painter] ?? { w: SPRITE_W, h: SPRITE_H };
}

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

type Painter = (brush: Brush, visual: SeafoodVisual) => void;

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

/** Lit from the upper left: the top of a shape is light, its underside in shadow. */
function bodyShader(tones: Tones): (nx: number, ny: number) => number {
  return (nx, ny) => (ny < -0.5 || (nx < -0.55 && ny < 0.1) ? tones.light : ny > 0.55 ? tones.shadow : tones.mid);
}

/** Colours one pixel of the animal's inside, never its outline or the water around it. */
function over(pc: PixelCanvas, x: number, y: number, color: number): void {
  const at = pc.get(Math.round(x), Math.round(y));
  if (at !== EMPTY && at !== PIXEL_OUTLINE) pc.set(Math.round(x), Math.round(y), color);
}

/** One pixel at the nearest whole position. */
function dot(pc: PixelCanvas, x: number, y: number, color: number): void {
  pc.set(Math.round(x), Math.round(y), color);
}

/** A 1px line drawn with `over`: markings and grooves that stay inside the outline. */
function lineOver(pc: PixelCanvas, x0: number, y0: number, x1: number, y1: number, color: number): void {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    over(pc, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), color);
  }
}

/** A line through several points. */
function polyline(pc: PixelCanvas, points: readonly (readonly [number, number])[], color: number): void {
  for (let i = 1; i < points.length; i++) pc.line(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1], 1, 1, color);
}

/** A 2×2 eye with a white glint. */
function eye(pc: PixelCanvas, x: number, y: number, glintRight = false): void {
  const [ex, ey] = [Math.round(x), Math.round(y)];
  for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) pc.set(ex + ox, ey + oy, PIXEL_OUTLINE);
  pc.set(glintRight ? ex + 1 : ex, ey, WHITE);
}

/**
 * A shrimp in profile (33×22): a hunched abdomen of six segments ending in a tail fan, a carapace with a toothed
 * rostrum, a black eye, two long antennae swept back over the body, walking legs under the head and swimmerets under
 * the tail. `banded` stripes the segments in the accent colour (tiger shrimp); `plain` only marks their joints.
 */
const paintShrimp: Painter = ({ pc, dx, frame, tones }, { markings = 'plain' }) => {
  const { animation, phase } = frame;
  const moving = animation === 'moving';
  const sick = animation === 'sick';
  const eating = animation === 'eating';
  const curl = moving ? (phase ? 2.5 : 1) : eating ? 1 : sick ? 2 : 0;
  const droop = sick ? 1 : 0;
  const shader = bodyShader(tones);
  const spine = (t: number) => ({
    x: 8 + 14 * t + dx,
    y: 14 - 5 * Math.sin(Math.PI * t * 0.95) + (1 - t) * (1 - t) * curl * 1.5 + droop * t,
    r: 2.2 + 1.9 * t,
  });

  // Tail fan: three blades spread from the end of the tail, wider as it flicks.
  const tail = spine(0);
  const spread = moving && phase ? 3.5 : 2.5;
  pc.line(tail.x, tail.y, tail.x - 5, tail.y - spread, 3, 2, tones.accent);
  pc.line(tail.x, tail.y, tail.x - 5, tail.y + spread, 3, 2, tones.accent);
  pc.line(tail.x, tail.y, tail.x - 5.5, tail.y, 3, 2, tones.accent);
  for (let i = 0; i <= 16; i++) {
    const { x, y, r } = spine(i / 16);
    pc.fillEllipse(x, y, r * 1.05, r, shader);
  }
  const headY = 11.5 + droop;
  pc.fillEllipse(25.5 + dx, headY, 6, 4.2, shader);
  pc.outline(PIXEL_OUTLINE);

  // Segment joints (or bands), the groove of the carapace, a sheen along the back and the ribs of the tail fan.
  const band = markings === 'banded' ? tones.accent : tones.shadow;
  for (let k = 1; k <= 6; k++) {
    const { x, y, r } = spine(k / 6.6);
    lineOver(pc, x, y - r + 1, x - 1, y + r - 1, band);
  }
  lineOver(pc, 23 + dx, headY - 3, 22.5 + dx, headY + 2, band);
  for (let i = 2; i <= 12; i++) {
    const { x, y, r } = spine(i / 16);
    over(pc, Math.round(x), Math.round(y - r + 1.2), tones.light);
  }
  lineOver(pc, tail.x - 4, tail.y - spread * 0.7, tail.x - 1, tail.y, tones.dark);
  lineOver(pc, tail.x - 4, tail.y + spread * 0.7, tail.x - 1, tail.y, tones.dark);

  // Rostrum: a toothed spike forward and up from the head; then the eye.
  pc.line(29.5 + dx, headY - 2, 32.5 + dx, headY - 4.5, 1, 1, tones.dark);
  dot(pc, 30 + dx, headY - 4, tones.dark);
  dot(pc, 31.5 + dx, headY - 5, tones.dark);
  eye(pc, 27 + dx, headY - 2.5);

  // Walking legs under the head and swimmerets under the tail, beating in turn while it swims.
  for (let leg = 0; leg < 5; leg++) {
    const x = 21.5 + leg * 1.8 + dx;
    const swing = moving && (leg + phase) % 2 === 0 ? 1 : 0;
    const limp = sick ? 1 : 0;
    pc.line(x, headY + 4, x + 1 - swing - limp, headY + 7 + (leg % 2) - limp, 1, 1, tones.dark);
  }
  for (const t of [0.3, 0.45, 0.6, 0.75]) {
    const { x, y, r } = spine(t);
    const beat = moving && Math.round(t * 20 + phase) % 2 === 0 ? 1 : 0;
    pc.line(x, y + r, x - 1 - beat, y + r + 2, 1, 1, tones.accent);
  }

  // Antennae: two long whips that leave the head forward and sweep back over the body, or reach down to the food.
  const wag = phase ? 1 : 0;
  const sag = sick ? 2 : 0;
  polyline(pc, [[29 + dx, headY - 3], [28.5 + dx, headY - 6], [25 + dx, headY - 8.5 + sag], [17 + dx, headY - 10 + sag + wag], [9 + dx, headY - 9.5 + sag + wag], [3 + dx, headY - 7.5 + sag]], tones.dark);
  if (eating) {
    polyline(pc, [[30 + dx, headY - 1], [32 + dx, headY + 2], [32 + dx, headY + 7 + wag]], tones.dark);
  } else {
    polyline(pc, [[30 + dx, headY - 3], [31 + dx, headY - 7], [28.5 + dx, headY - 10.5 + sag], [21 + dx, headY - 11.5 - wag + sag], [14 + dx, headY - 11.5 - wag + sag]], tones.dark);
  }
  pc.line(31 + dx, headY + 1, 32.5 + dx, headY + 1.5 + wag, 1, 1, tones.accent);
};

/** One jointed leg (thick, then thinner to its tip), outlined on its own so neighbouring legs stay apart. */
function leg(under: PixelCanvas, tones: Tones, points: readonly (readonly [number, number])[], paddle?: readonly [number, number]): void {
  const one = new PixelCanvas(under.width, under.height);
  for (let i = 1; i < points.length; i++) {
    const last = i === points.length - 1 && !paddle;
    one.line(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1], 3, last ? 1 : 3, tones.mid);
  }
  if (paddle) one.fillEllipse(paddle[0], paddle[1], 3, 1.8, tones.accent);
  one.shadeEdges(tones.mid, tones.light, tones.shadow);
  one.outline(PIXEL_OUTLINE);
  under.underlay(one);
}

/**
 * A crab seen from above (42×28): a wide shell with teeth along its front edge, eyes on stalks, two jointed claws with
 * pincers that open and shut (the right one lost when `clawless`) and four legs a side. A `swimmer` (blue swimming
 * crab) has long side spines, slim claws and paddles for its last legs; a `mud` crab is bulky with heavy claws.
 * `spotted` dots the shell in the accent colour.
 */
const paintCrab: Painter = ({ pc, dx, frame, tones }, { crab = 'mud', markings = 'plain' }) => {
  const { animation, phase } = frame;
  const swimmer = crab === 'swimmer';
  const sick = animation === 'sick';
  const eating = animation === 'eating';
  const moving = animation === 'moving';
  const cx = 20.5 + dx;
  const cy = 15.5 + (sick ? 1 : 0);
  const rx = swimmer ? 11 : 10;
  const ry = swimmer ? 5.2 : 6.2;
  const shader = bodyShader(tones);
  const sides = [-1, 1] as const;

  // Legs, back to front, on their own layer under the shell: three walking legs and a last pair (paddles on a swimmer).
  const legs = new PixelCanvas(pc.width, pc.height);
  for (const s of sides) {
    const kick = moving && phase ? 1 : 0;
    if (swimmer) leg(legs, tones, [[cx + s * 6, cy + 3.5], [cx + s * 9.5, cy + 7.5]], [cx + s * 12, cy + 9 + kick]);
    else leg(legs, tones, [[cx + s * 6, cy + 3.5], [cx + s * 10, cy + 7], [cx + s * 13, cy + 10.5 - kick]]);
    for (let k = 2; k >= 0; k--) {
      const lift = moving && (k + phase + (s > 0 ? 1 : 0)) % 2 === 0 ? 1.5 : 0;
      const base: [number, number] = [cx + s * 7.5, cy + k * 2];
      const knee: [number, number] = sick ? [cx + s * (11 + k), cy + 1.5 + k * 2.5] : [cx + s * (13 + k * 0.8), cy - 1 + k * 3 - lift];
      const tip: [number, number] = sick ? [cx + s * (10 + k), cy + 4.5 + k * 2.5] : [cx + s * (16.5 + k * 0.6), cy + 3.5 + k * 3 - lift];
      leg(legs, tones, [base, knee, tip]);
    }
  }

  // Claws: an arm out to the side, then a palm with two fingers that point inwards; eating, the left one feeds.
  const palmRx = swimmer ? 3.4 : 4.2;
  const palmRy = swimmer ? 2.2 : 3;
  const claws: { s: -1 | 1; palm: [number, number]; open: number }[] = [];
  for (const s of sides) {
    if (s > 0 && frame.clawless) continue;
    const drop = sick ? 3 : moving && phase ? -1 : 0;
    const toMouth = eating && s < 0;
    const palm: [number, number] = toMouth ? [cx - 9, cy - 9.5] : [cx + s * (swimmer ? 15 : 14.5), cy - 8.5 + drop];
    const elbow: [number, number] = toMouth ? [cx - 12.5, cy - 4.5] : [cx + s * 13, cy - 3.5 + drop];
    pc.line(cx + s * 7, cy - 2.5, elbow[0], elbow[1], 3, 3, tones.mid);
    pc.line(elbow[0], elbow[1], palm[0] + s, palm[1] + 1, 3, 3, tones.mid);
    pc.fillEllipse(palm[0], palm[1], palmRx, palmRy, shader);
    const open = sick ? 0 : eating ? 1 + phase : moving ? phase : 0;
    const reach = swimmer ? 4.6 : 4;
    // Fixed finger above, moving finger below: both point at the middle.
    pc.fillEllipse(palm[0] - s * reach, palm[1] - 1.2 - open * 0.5, swimmer ? 3.6 : 3.2, 1.4, tones.accent);
    pc.fillEllipse(palm[0] - s * (reach - 0.4), palm[1] + 1.2 + open * 0.5, swimmer ? 3.2 : 2.8, 1.3, tones.accent);
    claws.push({ s, palm, open });
  }
  if (frame.clawless) pc.fillEllipse(cx + 8.5, cy - 3, 1.6, 1.6, tones.mid);

  // Shell, with teeth along its front edge (and a long spine at each side on a swimmer), and the eye stalks.
  pc.fillEllipse(cx, cy, rx, ry, shader);
  for (const s of sides) {
    for (let k = 0; k < (swimmer ? 6 : 4); k++) {
      const off = 4.5 + k * (swimmer ? 1.05 : 1.5);
      const edge = cy - ry * Math.sqrt(Math.max(0, 1 - (off / rx) ** 2));
      dot(pc, cx + s * off - 0.5, edge - 1, tones.mid);
    }
    if (swimmer) pc.line(cx + s * (rx - 2), cy - 2, cx + s * (rx + 6), cy - 5, 3, 1, tones.mid);
  }
  pc.outline(PIXEL_OUTLINE);
  pc.underlay(legs);

  // Grooves and a glint on the shell, the slit between the fingers, spots.
  lineOver(pc, cx - 3.5, cy - 2.5, cx - 2.5, cy + 1.5, tones.shadow);
  lineOver(pc, cx + 3.5, cy - 2.5, cx + 2.5, cy + 1.5, tones.shadow);
  lineOver(pc, cx - 6, cy - ry + 1.8, cx - 1.5, cy - ry + 1.3, tones.light);
  for (const { s, palm, open } of claws) {
    lineOver(pc, palm[0] - s * 1.5, palm[1] - palmRy + 1.5, palm[0] + s * 1.5, palm[1] - palmRy + 1.5, tones.light);
    if (open === 0) lineOver(pc, palm[0] - s * 2.5, palm[1], palm[0] - s * 5.5, palm[1], tones.dark);
  }
  if (markings === 'spotted') {
    for (const [x, y] of [[-6, -2], [-3, -3], [0, -3], [3, -3], [6, -2], [-8, 0], [-5, 1], [5, 1], [8, 0], [-1, 2], [1, 2], [0, 0], [-7, -3], [7, -3]]) {
      over(pc, Math.round(cx + x), Math.round(cy + y), tones.accent);
    }
  }
  for (const s of sides) pc.line(cx + s * 2.5, cy - ry + 0.5, cx + s * 3, cy - ry - 1.5, 1, 1, PIXEL_OUTLINE);
  const eyeY = Math.round(cy - ry - 3);
  eye(pc, Math.round(cx - 4), eyeY);
  eye(pc, Math.round(cx + 2.5), eyeY, true);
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
const paintShell: Painter = ({ pc, dx, frame, tones }, { shell = 'clam' }) => {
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
  const { w, h } = spriteSize(species);
  const pc = new PixelCanvas(w, h);
  painter({ pc, dx: 0, frame, tones: tonesOf(species, frame) }, species.visual);
  if (frame.animation === 'molting') {
    const ghost = new PixelCanvas(w, h);
    painter({ pc: ghost, dx: -Math.round(w / 8), frame: { ...frame, animation: 'idle' }, tones: tonesOf(species, frame, GHOST) }, species.visual);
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
