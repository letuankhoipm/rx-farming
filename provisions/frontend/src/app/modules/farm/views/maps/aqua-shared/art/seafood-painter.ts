import { SeafoodAnimation, SeafoodPainter, SeafoodSpecies, SeafoodVisual } from '@aquaculture/index';
import { PixelCanvas } from '@render/assets/pixel-canvas';
import { PIXEL_OUTLINE } from '@render/assets/pixel-palette';
import { lerpColor } from '@core/graphics/color.func';

/**
 * Line widths and offsets of the shrimp, crab and fish painters are given in art pixels at this scale (art pixels per
 * unit of their drawing); the painters scale them with `px` and `k / TUNED`.
 */
const TUNED = 1.7;
/**
 * Texels per displayed px: the grain of the farm's trees and crops (`tree.pixelDetail`) and animals
 * (`ANIMAL_TEXELS_PER_TILE`, 128 for a 64 px tile), so a shrimp and a chicken show the same size of pixel.
 */
export const SEAFOOD_TEXELS_PER_PX = 2;

/** The box every species is shown in at full size, in display px: the icon of a Sea Bay tile. */
export const SEAFOOD_BOX = { w: 48, h: 32 } as const;

/** Full size of every sprite, in texels: the box at the farm's grain. */
const FULL_W = SEAFOOD_BOX.w * SEAFOOD_TEXELS_PER_PX;
const FULL_H = SEAFOOD_BOX.h * SEAFOOD_TEXELS_PER_PX;

/**
 * Size of each painter's drawing in its own units, an animal facing right, and `unit`, its units per `k` (the fish is
 * laid out in `k / TUNED`). Each is painted at the `k` that fills the full sprite with it.
 */
const DESIGN: Record<SeafoodPainter, { w: number; h: number; unit: number }> = {
  shrimp: { w: 33, h: 22, unit: 1 },
  crab: { w: 42, h: 28, unit: 1 },
  fish: { w: 49, h: 33, unit: 1 / TUNED },
  squid: { w: 24, h: 16, unit: 1 },
  shell: { w: 24, h: 16, unit: 1 },
};

/** The full sprite of a species: its size in texels and `k`, its texels per unit of drawing. */
function fullOf(species: SeafoodSpecies): { w: number; h: number; k: number } {
  const design = DESIGN[species.visual.painter] ?? DESIGN.fish;
  return { w: FULL_W, h: FULL_H, k: FULL_W / design.w / design.unit };
}

/** A sprite scale rounded to twentieths, so only a handful of sizes are painted and kept. */
function snapScale(scale: number): number {
  return Math.max(0.05, Math.round(scale * 20) / 20);
}

/**
 * Size in art pixels of the sprites of a species, painted at `scale` of its full size. The Underwater View asks for
 * them at the size it draws them and shows them one sprite pixel per canvas pixel, instead of scaling a full-size
 * sprite down (which loses eyes, antennae and outlines).
 */
export function spriteSize(species: SeafoodSpecies, scale = 1): { w: number; h: number } {
  const full = fullOf(species);
  const at = snapScale(scale);
  return { w: Math.max(6, Math.round(full.w * at)), h: Math.max(4, Math.round(full.h * at)) };
}

/** Size in display px of a species shown at `scale` of its full size: the same box for every species. */
export function displaySize(scale = 1): { w: number; h: number } {
  return { w: SEAFOOD_BOX.w * scale, h: SEAFOOD_BOX.h * scale };
}

/** A thickness or size given in art pixels at `TUNED`, at the scale `k` paints. */
function px(size: number, k: number): number {
  return Math.max(1, Math.round((size * k) / TUNED));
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
  /** Lighter than `light`: glints, the lit rim, a fish's belly. */
  highlight: number;
  shadow: number;
  /** Darker than `shadow`: the rim away from the light. */
  deep: number;
  accent: number;
  accentLight: number;
  dark: number;
}

/** Where a painter draws: the canvas, the x offset (the molt ghost is the same animal, shifted) and the frame. */
interface Brush {
  pc: PixelCanvas;
  /** Texels per unit of the drawing (see `fullOf`), less for a sprite painted smaller. */
  k: number;
  dx: number;
  frame: SpriteFrame;
  tones: Tones;
}

type Painter = (brush: Brush, visual: SeafoodVisual) => void;

type Point = readonly [number, number];

export function hexColor(hex: string): number {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return Number.isFinite(value) ? value : 0x888888;
}

/**
 * The five tones of one colour, as the farm's animals ramp theirs (`animal-painter.ts`): softer steps than a cartoon,
 * so the shading reads at the farm's grain.
 */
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
  return {
    mid,
    light: lerpColor(mid, WHITE, 0.2),
    highlight: lerpColor(mid, WHITE, 0.42),
    shadow: lerpColor(mid, BLACK, 0.17),
    deep: lerpColor(mid, BLACK, 0.34),
    accent,
    accentLight: lerpColor(accent, WHITE, 0.3),
    dark: lerpColor(accent, BLACK, 0.34),
  };
}

// ------------------------------------------------------------ brushes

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

/** `lineOver` through several points. */
function polyOver(pc: PixelCanvas, points: readonly Point[], color: number): void {
  for (let i = 1; i < points.length; i++) lineOver(pc, points[i - 1][0], points[i - 1][1], points[i][0], points[i][1], color);
}

/** A line through several points. */
function polyline(pc: PixelCanvas, points: readonly Point[], color: number): void {
  for (let i = 1; i < points.length; i++) pc.line(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1], 1, 1, color);
}

/** Fills a polygon (fins, the membrane between their rays), pixel centres inside by the even-odd rule. */
function fillPolygon(pc: PixelCanvas, points: readonly Point[], color: number): void {
  const ys = points.map(([, y]) => y);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
    const yc = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[(i + 1) % points.length];
      if (y0 <= yc !== y1 <= yc) xs.push(x0 + ((yc - y0) / (y1 - y0)) * (x1 - x0));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) pc.set(x, y, color);
    }
  }
}

/** Colour of a pixel from its place in the shape (`nx`/`ny` in -1..1, `r2` = nx² + ny²) and on the canvas. */
type Tone = (nx: number, ny: number, r2: number, x: number, y: number) => number;

function fillLit(pc: PixelCanvas, cx: number, cy: number, rx: number, ry: number, tone: Tone): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const r2 = nx * nx + ny * ny;
      if (r2 <= 1) pc.set(x, y, tone(nx, ny, r2, x, y));
    }
  }
}

/** The 4×4 ordered dither of the farm's animals. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Up to `step` up or down, in the 4×4 ordered pattern, so the borders between tones dither as the farm's animals do. */
const dither = (x: number, y: number, step: number) => (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * 2 * step;

/**
 * An ellipse lit from the upper left in five tones (highlight, light, mid, shadow, deep), darker towards its rim so it
 * reads round: the light and the steps of the farm's animals (`blobs` and `pick` in `animal-painter.ts`).
 */
function fillShaded(pc: PixelCanvas, cx: number, cy: number, rx: number, ry: number, tones: Tones): void {
  fillLit(pc, cx, cy, rx, ry, (nx, ny, r2, x, y) => {
    const lit = -(nx * 0.5 + ny * 0.72) - 0.42 * r2 * r2 + dither(x, y, 0.08);
    if (lit > 0.6) return tones.highlight;
    if (lit > 0.25) return tones.light;
    if (lit > -0.22) return tones.mid;
    if (lit > -0.58) return tones.shadow;
    return tones.deep;
  });
}

/** 0..1, the same for a pixel every time: granules and mottling. */
function grain(x: number, y: number): number {
  return (((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0) % 997) / 997;
}

/**
 * A round eye, 4 texels across at full size (3 smaller, 2 on a sprite painted small, as the eyes of the farm's animals
 * scale with them), with a white glint, in a ring of `socket` colour when given. `x`/`y` is its top left.
 */
function eye(pc: PixelCanvas, x: number, y: number, k: number, glintRight = false, socket?: number): void {
  const [ex, ey] = [Math.round(x), Math.round(y)];
  const n = k >= 2.6 ? 4 : k >= 1.4 ? 3 : 2;
  const corner = (ox: number, oy: number, size: number) => (ox === 0 || ox === size - 1) && (oy === 0 || oy === size - 1);
  if (socket !== undefined && n >= 3) {
    for (let oy = -1; oy <= n; oy++) for (let ox = -1; ox <= n; ox++) if (!corner(ox + 1, oy + 1, n + 2)) over(pc, ex + ox, ey + oy, socket);
  }
  for (let oy = 0; oy < n; oy++) for (let ox = 0; ox < n; ox++) if (n < 4 || !corner(ox, oy, n)) pc.set(ex + ox, ey + oy, PIXEL_OUTLINE);
  const inset = n === 4 ? 1 : 0;
  pc.set(glintRight ? ex + n - 1 - inset : ex + inset, ey + inset, WHITE);
  if (n >= 3) pc.set(glintRight ? ex + inset : ex + n - 1 - inset, ey + n - 1 - inset, lerpColor(PIXEL_OUTLINE, WHITE, 0.35));
}

// ------------------------------------------------------------ painters

/**
 * A shrimp in profile (73×49 at full size): a hunched abdomen of six plated segments ending in a tail fan (telson and two uropods a
 * side, ribbed), a carapace with its grooves and a toothed rostrum, an eye in its socket, two long antennae swept back
 * over the body, antennules and an antennal scale in front, jointed walking legs (pincers on the front three) and
 * forked swimmerets. `banded` stripes the segments in the accent colour (tiger shrimp); `plain` marks their joints,
 * the dark vein along the back and a few red dots (whiteleg shrimp).
 */
const paintShrimp: Painter = ({ pc, k, dx, frame, tones }, { markings = 'plain' }) => {
  const { animation, phase } = frame;
  const moving = animation === 'moving';
  const sick = animation === 'sick';
  const eating = animation === 'eating';
  const banded = markings === 'banded';
  const f = k / TUNED;
  const curl = moving ? (phase ? 2.5 : 1) : eating ? 1 : sick ? 2 : 0;
  const droop = sick ? 1 : 0;
  const spine = (t: number) => ({
    x: (8 + 14 * t) * k + dx,
    y: (14 - 5 * Math.sin(Math.PI * t * 0.95) + (1 - t) * (1 - t) * curl * 1.5 + droop * t) * k,
    r: (2.2 + 1.9 * t) * k,
  });
  const headY = (11.5 + droop) * k;
  const X = (v: number) => v * k + dx;
  const Y = (v: number) => headY + v * k;

  // Tail fan: two uropods a side around the telson, spread wider as the tail flicks.
  const tail = spine(0);
  const spread = (moving && phase ? 3.5 : 2.5) * k;
  const blades = [-1, -0.45, 0.45, 1].map((f) => ({ oy: spread * f, len: (Math.abs(f) === 1 ? 5 : 5.6) * k }));
  for (const { oy, len } of blades) pc.line(tail.x, tail.y, tail.x - len, tail.y + oy, px(4, k), px(3, k), tones.accent);
  const telson = 6.4 * k;
  pc.line(tail.x, tail.y, tail.x - telson, tail.y, px(3, k), 1, tones.accent);

  for (let i = 0; i <= 24; i++) {
    const { x, y, r } = spine(i / 24);
    fillShaded(pc, x, y, r * 1.05, r, tones);
  }
  fillShaded(pc, X(25.5), headY, 6 * k, 4.2 * k, tones);
  // Antennal scale: the flat blade in front of the head.
  pc.fillEllipse(X(30.6), Y(0.9), 2.6 * f, 1.5 * f, tones.light);
  pc.outline(PIXEL_OUTLINE);

  // Abdomen: the joint at the back of each segment (a band on a tiger shrimp), the lit edge of the next plate, the
  // plate (pleuron) on its flank, a sheen along the back and, on a plain one, the vein and a few red dots.
  for (let j = 1; j <= 6; j++) {
    const { x, y, r } = spine(j / 6.6);
    const prev = spine((j - 1) / 6.6);
    lineOver(pc, x, y - r + 1, x - 1.5, y + r - 1, banded ? tones.accent : tones.shadow);
    if (banded) lineOver(pc, x - 1, y - r + 1, x - 2.5, y + r - 1, tones.accent);
    lineOver(pc, x + 1, y - r + 1.5, x - 0.5, y + r - 1.5, banded ? tones.dark : tones.light);
    lineOver(pc, prev.x + 1, prev.y + prev.r * 0.5, x - 1, y + r * 0.5, tones.shadow);
  }
  for (let i = 2; i <= 22; i++) {
    const { x, y, r } = spine(i / 24);
    over(pc, x, y - r + 1.4, i % 3 === 0 ? tones.highlight : tones.light);
    if (!banded && i % 2 === 0) over(pc, x, y - r * 0.4, tones.shadow);
  }
  if (!banded) {
    for (const t of [0.16, 0.3, 0.44, 0.58, 0.72]) {
      const { x, y, r } = spine(t);
      over(pc, x - 1, y + r * 0.25, tones.accent);
      over(pc, x + 1, y + r * 0.45, tones.accent);
    }
  }
  // Ribs of the tail fan and the lit middle of the telson.
  for (const { oy, len } of blades) {
    lineOver(pc, tail.x - tail.r, tail.y + (oy * tail.r) / len, tail.x - len + 1.5, tail.y + (oy * (len - 1.5)) / len, tones.dark);
  }
  lineOver(pc, tail.x - tail.r, tail.y, tail.x - telson + 2.5 * f, tail.y, tones.accentLight);

  // Carapace: the cervical groove (lit on its far wall), the groove along the gills, the ridge of the back and the
  // hepatic spine.
  const groove = banded ? tones.accent : tones.shadow;
  polyOver(pc, [[X(23), Y(-3.4)], [X(22.2), Y(-0.6)], [X(22.8), Y(2.4)]], groove);
  polyOver(pc, [[X(23.6), Y(-3.4)], [X(22.8), Y(-0.6)], [X(23.4), Y(2.4)]], banded ? tones.dark : tones.light);
  lineOver(pc, X(25), Y(0.6), X(29), Y(1.6), tones.shadow);
  for (let x = Math.ceil(X(21.5)); x <= X(28.5); x++) {
    const nx = (x - X(25.5)) / (6 * k);
    over(pc, x, headY - 4.2 * k * Math.sqrt(Math.max(0, 1 - nx * nx)) + 1.5, x % 2 ? tones.highlight : tones.light);
  }
  over(pc, X(28.2), Y(-0.6), tones.deep);

  // Rostrum: a spike forward and up from the head, toothed above and once below; then the eye in its socket.
  const r0: Point = [X(29.5), Y(-2)];
  const r1: Point = [X(32.6), Y(-4.6)];
  const along = (t: number): Point => [r0[0] + (r1[0] - r0[0]) * t, r0[1] + (r1[1] - r0[1]) * t];
  pc.line(r0[0], r0[1], r1[0], r1[1], px(2, k), 1, tones.dark);
  for (const t of [0.2, 0.4, 0.6, 0.8]) dot(pc, along(t)[0], along(t)[1] - 1.6 * f, tones.dark);
  dot(pc, along(0.65)[0], along(0.65)[1] + 1.4 * f, tones.dark);
  eye(pc, X(27), Y(-2.5) - f, k, false, tones.shadow);

  // Walking legs under the head, beating in turn while it swims, with a knee and (front three) a pincer.
  for (let n = 0; n < 5; n++) {
    const x = X(21.5 + n * 1.8);
    const swing = moving && (n + phase) % 2 === 0 ? k : 0;
    const limp = sick ? k : 0;
    const knee: Point = [x + 0.6 * k - swing, Y(5.6) - limp];
    const tip: Point = [x + 1.4 * k - swing - limp, Y(7.2 + (n % 2)) - limp];
    polyline(pc, [[x, Y(3.6)], knee, tip], tones.dark);
    dot(pc, knee[0], knee[1], tones.accentLight);
    if (n < 3) dot(pc, tip[0] + 1, tip[1] - 1, tones.dark);
  }
  // Swimmerets under the tail, forked, beating in turn.
  for (const t of [0.24, 0.36, 0.48, 0.6, 0.72]) {
    const { x, y, r } = spine(t);
    const beat = moving && Math.round(t * 25 + phase) % 2 === 0 ? k : 0;
    const tip: Point = [x - k - beat, y + r + 2 * k];
    pc.line(x, y + r - f, tip[0], tip[1], px(2, k), 1, tones.accent);
    pc.line(x - 0.3 * k - beat / 2, y + r + 0.6 * k, tip[0] + 1.5 * f, tip[1] + 0.5 * f, 1, 1, tones.accentLight);
  }

  // Antennae: two long whips that leave the head forward and sweep back over the body, or reach down to the food;
  // short antennules and the mouth feelers in front.
  const wag = phase ? k : 0;
  const sag = sick ? 2 * k : 0;
  polyline(pc, [[X(29), Y(-3)], [X(28.5), Y(-6)], [X(25), Y(-8.5) + sag], [X(17), Y(-10) + sag + wag], [X(9), Y(-9.5) + sag + wag], [X(3), Y(-7.5) + sag]], tones.dark);
  if (eating) {
    polyline(pc, [[X(30), Y(-1)], [X(32), Y(2)], [X(32), Y(7) + wag]], tones.dark);
  } else {
    polyline(pc, [[X(30), Y(-3)], [X(31), Y(-7)], [X(28.5), Y(-10.5) + sag], [X(21), Y(-11.5) - wag + sag], [X(14), Y(-11.5) - wag + sag]], tones.dark);
  }
  polyline(pc, [[X(30.5), Y(-1.8)], [X(31.8), Y(-2.8)], [X(32.5), Y(-2.2) + phase]], tones.dark);
  pc.line(X(31), Y(1), X(32.5), Y(1.5) + wag, 1, 1, tones.accent);
};

/**
 * One jointed leg (thick, then thinner to its tip), outlined on its own so neighbouring legs stay apart, with a knob at
 * each joint and a dark claw at its tip, or a ribbed paddle.
 */
function leg(under: PixelCanvas, tones: Tones, k: number, points: readonly Point[], paddle?: Point): void {
  const one = new PixelCanvas(under.width, under.height);
  for (let i = 1; i < points.length; i++) {
    const last = i === points.length - 1 && !paddle;
    one.line(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1], px(i === 1 ? 5 : 4, k), px(last ? 2 : 4, k), tones.mid);
  }
  if (paddle) one.fillEllipse(paddle[0], paddle[1], 3 * k, 1.8 * k, tones.accent);
  one.shadeEdges(tones.mid, tones.light, tones.shadow);
  one.outline(PIXEL_OUTLINE);
  for (let i = 1; i < points.length - (paddle ? 0 : 1); i++) {
    const [x, y] = points[i];
    const [ax, ay] = points[i - 1];
    const len = Math.hypot(ax - x, ay - y) || 1;
    over(one, x, y, tones.deep);
    over(one, x + ((ax - x) / len) * 1.2 * k, y + ((ay - y) / len) * 1.2 * k, tones.highlight);
  }
  if (paddle) {
    for (const oy of [-1, 1]) lineOver(one, paddle[0] - 1.8 * k, paddle[1] + oy, paddle[0] + 1.8 * k, paddle[1] + oy, tones.dark);
  } else {
    const [a, b] = [points[points.length - 2], points[points.length - 1]];
    lineOver(one, a[0] + (b[0] - a[0]) * 0.55, a[1] + (b[1] - a[1]) * 0.55, b[0], b[1], tones.dark);
  }
  under.underlay(one);
}

/**
 * A crab seen from above (93×62 at full size): a wide shell lit along its front rim, with teeth along its front edge, the H-shaped
 * groove and the ridges over the gills, eyes on stalks with the antennae between them, two jointed claws with toothed
 * fingers that open and shut (the right one lost when `clawless`) and four legs a side with knobbed joints and dark
 * claws. A `swimmer` (blue swimming crab) has long side spines, slim spiny claws and ribbed paddles for its last legs;
 * a `mud` crab is bulky with heavy claws and a granular shell. `spotted` mottles the shell in the accent colour.
 */
const paintCrab: Painter = ({ pc, k, dx, frame, tones }, { crab = 'mud', markings = 'plain' }) => {
  const { animation, phase } = frame;
  const swimmer = crab === 'swimmer';
  const sick = animation === 'sick';
  const eating = animation === 'eating';
  const moving = animation === 'moving';
  const f = k / TUNED;
  const cx = 20.5 * k + dx;
  const cy = (15.5 + (sick ? 1 : 0)) * k;
  const rx = (swimmer ? 11 : 10) * k;
  const ry = (swimmer ? 5.2 : 6.2) * k;
  const at = (x: number, y: number): Point => [cx + x * k, cy + y * k];
  const sides = [-1, 1] as const;

  // Legs, back to front, on their own layer under the shell: three walking legs and a last pair (paddles on a swimmer).
  const legs = new PixelCanvas(pc.width, pc.height);
  for (const s of sides) {
    const kick = moving && phase ? 1 : 0;
    if (swimmer) leg(legs, tones, k, [at(s * 6, 3.5), at(s * 9.5, 7.5)], at(s * 12, 9 + kick));
    else leg(legs, tones, k, [at(s * 6, 3.5), at(s * 10, 7), at(s * 13, 10.5 - kick)]);
    for (let n = 2; n >= 0; n--) {
      const lift = moving && (n + phase + (s > 0 ? 1 : 0)) % 2 === 0 ? 1.5 : 0;
      const knee = sick ? at(s * (11 + n), 1.5 + n * 2.5) : at(s * (13 + n * 0.8), -1 + n * 3 - lift);
      const tip = sick ? at(s * (10 + n), 4.5 + n * 2.5) : at(s * (16.5 + n * 0.6), 3.5 + n * 3 - lift);
      leg(legs, tones, k, [at(s * 7.5, n * 2), knee, tip]);
    }
  }

  // Claws: an arm out to the side with a wrist, then a palm with two fingers that point inwards; eating, the left one
  // feeds.
  const palmRx = (swimmer ? 3.4 : 4.2) * k;
  const palmRy = (swimmer ? 2.2 : 3) * k;
  const claws: { s: -1 | 1; palm: Point; elbow: Point; open: number; upper: Point; lower: Point; urx: number; lrx: number }[] = [];
  for (const s of sides) {
    if (s > 0 && frame.clawless) continue;
    const drop = sick ? 3 : moving && phase ? -1 : 0;
    const toMouth = eating && s < 0;
    const palm = toMouth ? at(-9, -9.5) : at(s * (swimmer ? 15 : 14.5), -8.5 + drop);
    const elbow = toMouth ? at(-12.5, -4.5) : at(s * 13, -3.5 + drop);
    const shoulder = at(s * 7, -2.5);
    pc.line(shoulder[0], shoulder[1], elbow[0], elbow[1], px(5, k), px(5, k), tones.mid);
    pc.line(elbow[0], elbow[1], palm[0] + s * k, palm[1] + k, px(5, k), px(5, k), tones.mid);
    fillShaded(pc, elbow[0], elbow[1], 2.8 * f, 2.6 * f, tones);
    fillShaded(pc, palm[0], palm[1], palmRx, palmRy, tones);
    const open = sick ? 0 : eating ? 1 + phase : moving ? phase : 0;
    const reach = (swimmer ? 4.6 : 4) * k;
    // Fixed finger above, moving finger below: both point at the middle.
    const upper: Point = [palm[0] - s * reach, palm[1] - (1.2 + open * 0.5) * k];
    const lower: Point = [palm[0] - s * (reach - 0.4 * k), palm[1] + (1.2 + open * 0.5) * k];
    const urx = (swimmer ? 3.6 : 3.2) * k;
    const lrx = (swimmer ? 3.2 : 2.8) * k;
    pc.fillEllipse(upper[0], upper[1], urx, 1.4 * k, tones.accent);
    pc.fillEllipse(lower[0], lower[1], lrx, 1.3 * k, tones.accent);
    claws.push({ s, palm, elbow, open, upper, lower, urx, lrx });
  }
  if (frame.clawless) fillShaded(pc, cx + 8.5 * k, cy - 3 * k, 1.6 * k, 1.6 * k, tones);

  // Shell, with teeth along its front edge and between the eyes (and a long spine at each side on a swimmer).
  fillShaded(pc, cx, cy, rx, ry, tones);
  for (const s of sides) {
    for (let j = 0; j < (swimmer ? 6 : 4); j++) {
      const off = (4.5 + j * (swimmer ? 1.05 : 1.5)) * k;
      const edge = cy - ry * Math.sqrt(Math.max(0, 1 - (off / rx) ** 2));
      pc.line(cx + s * off, edge + 0.5, cx + s * (off + 0.6 * k), edge - 1.8 * f, swimmer ? 1 : px(2, k), 1, tones.mid);
    }
    if (swimmer) pc.line(cx + s * (rx - 2 * k), cy - 2 * k, cx + s * (rx + 6 * k), cy - 5 * k, px(4, k), 1, tones.mid);
  }
  for (const t of [-1.5, -0.5, 0.5, 1.5]) dot(pc, cx + t * 1.6 * f, cy - ry - 0.6, tones.mid);
  pc.outline(PIXEL_OUTLINE);
  pc.underlay(legs);

  // The lit rim of the front edge; the H-shaped groove with the V of the stomach above it, each lit on its far wall;
  // the ridges over the gills.
  for (let x = Math.ceil(cx - rx * 0.75); x <= cx + rx * 0.75; x++) {
    const nx = (x + 0.5 - cx) / rx;
    over(pc, x, cy - ry * Math.sqrt(1 - nx * nx) + 1.6 * f, nx < -0.2 ? tones.highlight : tones.light);
  }
  for (const s of sides) {
    lineOver(pc, cx + s * 3.5 * k, cy - 2.5 * k, cx + s * 2.5 * k, cy + 1.5 * k, tones.shadow);
    lineOver(pc, cx + s * 3.5 * k + 1, cy - 2.5 * k, cx + s * 2.5 * k + 1, cy + 1.5 * k, tones.light);
    lineOver(pc, cx + s * f, cy - ry + 2.5 * f, cx + s * 3.2 * k, cy - 2.6 * k, tones.shadow);
    polyOver(pc, [[cx + s * 5.5 * k, cy - 3.6 * k], [cx + s * 7.6 * k, cy - 0.6 * k], [cx + s * 6.6 * k, cy + 2.6 * k]], tones.shadow);
  }
  lineOver(pc, cx - 2.6 * k, cy - 0.4 * k, cx + 2.6 * k, cy - 0.4 * k, tones.shadow);

  // Spots and mottling on a spotted shell, granules on a plain one.
  const spotted = markings === 'spotted';
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny > 0.8) continue;
      const g = grain(x - Math.round(dx), y);
      if (spotted && g < 0.11) over(pc, x, y, g < 0.075 ? tones.accent : tones.accentLight);
      else if (!spotted && g < 0.05) over(pc, x, y, tones.light);
    }
  }
  if (spotted) {
    for (const [x, y] of [[-6, -2], [-3, -3], [0, -3], [3, -3], [6, -2], [-8, 0], [-5, 1], [5, 1], [8, 0], [-1, 2], [1, 2], [0, 0], [-7, -3], [7, -3], [-10, -1], [10, -1], [-4, 3], [4, 3]]) {
      over(pc, cx + x * k, cy + y * k, tones.accent);
      over(pc, cx + x * k + 1, cy + y * k, tones.accent);
    }
  }

  // Claws: a lit ridge and a dark one along the palm, a knob on the wrist (spines on a swimmer), teeth along the inner
  // edge of the fingers, dark fingertips and the slit between closed fingers.
  for (const { s, palm, elbow, open, upper, lower, urx, lrx } of claws) {
    lineOver(pc, palm[0] - s * 1.5 * k, palm[1] - palmRy + 1.6 * f, palm[0] + s * 1.5 * k, palm[1] - palmRy + 1.6 * f, tones.highlight);
    lineOver(pc, palm[0] - s * 2 * k, palm[1] + palmRy * 0.4, palm[0] + s * 2.2 * k, palm[1] + palmRy * 0.25, tones.shadow);
    over(pc, elbow[0] - 0.5, elbow[1] - 1, tones.highlight);
    if (swimmer) {
      dot(pc, elbow[0] + s * 1.5 * f, elbow[1] - 3.2 * f, PIXEL_OUTLINE);
      dot(pc, (elbow[0] + palm[0]) / 2, (elbow[1] + palm[1]) / 2 - 3.2 * f, PIXEL_OUTLINE);
    } else {
      for (const t of [0.3, 0.6]) over(pc, palm[0] + s * (t * 4 - 1.5) * k, palm[1] - palmRy * 0.1, tones.light);
    }
    for (let i = 0; i < 4; i++) {
      over(pc, upper[0] - s * (i * 1.7 - 2) * f, upper[1] + 1.2 * f, tones.accentLight);
      over(pc, lower[0] - s * (i * 1.7 - 1.5) * f, lower[1] - 1.1 * f, tones.accentLight);
    }
    for (const [fx, fy, frx] of [[upper[0], upper[1], urx], [lower[0], lower[1], lrx]] as const) {
      over(pc, fx - s * (frx - 1.5 * f), fy, tones.dark);
      over(pc, fx - s * (frx - 2.5 * f), fy, tones.dark);
    }
    if (open === 0) lineOver(pc, palm[0] - s * 2.5 * k, palm[1], palm[0] - s * 5.5 * k, palm[1], tones.dark);
  }

  // Eye stalks with the eyes on top, and the short antennae between them.
  for (const s of sides) {
    const base: Point = [cx + s * 2.5 * k, cy - ry + 0.85 * f];
    const top: Point = [cx + s * 3 * k, cy - ry - 2.6 * f];
    pc.line(base[0] - 1, base[1], top[0] - 1, top[1], 1, 1, PIXEL_OUTLINE);
    pc.line(base[0], base[1], top[0], top[1], 1, 1, tones.shadow);
    pc.line(base[0] + 1, base[1], top[0] + 1, top[1], 1, 1, PIXEL_OUTLINE);
    pc.line(cx + s * 1.2 * f, cy - ry - 0.5 * f, cx + s * 2 * f, cy - ry - 4.5 * f, 1, 1, tones.dark);
    eye(pc, top[0] - (k >= 1.4 ? 1 : 0.5), top[1] - (k >= 1.4 ? 3 : 2), k, s > 0);
  }
};

/**
 * A fish in profile (64×43 at full size): a body with a dark back, a pale belly and a lattice of scales, a lateral line and the edge
 * of the gill cover, a spiny and a soft dorsal fin, anal and pelvic fins and a forked tail (all ribbed), a pectoral fin
 * that flaps as it swims, an eye ringed in the accent colour, a nostril and a mouth that opens to eat.
 */
const paintFish: Painter = ({ pc, k, dx, frame, tones }) => {
  const f = k / TUNED;
  const { animation, phase } = frame;
  const moving = animation === 'moving';
  const sick = animation === 'sick';
  const eating = animation === 'eating';
  const beat = moving ? (phase ? 2 : -2) : 0;
  const flap = moving || eating ? phase : 0;
  const droop = sick ? 2 : 0;
  const cy = (17 + (sick ? 2 : 0)) * f;
  const X = (x: number) => x * f + dx;
  const Y = (y: number) => cy + y * f;

  // Fins behind the body: forked tail, soft and spiny dorsal, anal and pelvic.
  pc.line(X(12), Y(-1), X(3), Y(-8 + beat), px(4, k), px(2, k), tones.accent);
  pc.line(X(12), Y(1), X(3), Y(8 + beat), px(4, k), px(2, k), tones.accent);
  pc.fillEllipse(X(7.5), Y(beat / 2), 3 * f, 3.6 * f, tones.accent);
  fillPolygon(pc, [[X(16), Y(-4)], [X(18), Y(-9.5 + droop)], [X(22), Y(-11 + droop)], [X(26), Y(-9 + droop)], [X(26), Y(-6)]], tones.accent);
  fillPolygon(pc, [[X(26), Y(-7)], [X(27), Y(-13 + droop)], [X(30), Y(-14.5 + droop)], [X(33), Y(-12.5 + droop)], [X(35.5), Y(-6.5)]], tones.accent);
  fillPolygon(pc, [[X(17), Y(4.5)], [X(18), Y(9.5 - droop / 2)], [X(22), Y(10 - droop / 2)], [X(25), Y(6.5)]], tones.accent);
  fillPolygon(pc, [[X(29), Y(6)], [X(28.5 - flap), Y(11 - droop / 2)], [X(33), Y(7.5)]], tones.accent);

  // Body, from the tail stalk to the snout, toned by height: dark back, pale belly.
  const skin: Tone = (_nx, _ny, _r2, x, y) => {
    const v = (y + 0.5 - cy) / (8 * f) + dither(x, y, 0.06);
    if (v < -0.88) return tones.deep;
    if (v < -0.6) return tones.shadow;
    if (v < -0.2) return tones.mid;
    if (v < 0.3) return tones.light;
    return v < 0.85 ? tones.highlight : tones.light;
  };
  fillLit(pc, X(15), cy, 5.5 * f, 3.8 * f, skin);
  fillLit(pc, X(27), cy, 13.5 * f, 8 * f, skin);
  fillLit(pc, X(37.5), Y(0.5), 7.5 * f, 6.5 * f, skin);
  pc.outline(PIXEL_OUTLINE);

  // Scales: a lattice of darker dots over the back and flank, a scale every 3 units across and 1.5 down.
  const scale = lerpColor(tones.mid, BLACK, 0.14);
  const scaleLight = lerpColor(tones.light, BLACK, 0.1);
  const row = Math.max(2, Math.round(1.5 * f));
  const across = 2 * row;
  for (let y = Math.round(Y(-7)); y <= Y(4); y += row) {
    for (let x = Math.round(X(14)); x <= X(34); x++) {
      if ((x - Math.round(dx) + (Math.floor(y / row) & 1) * row) % across !== 0) continue;
      const at = pc.get(x, y);
      if (at === tones.mid) pc.set(x, y, scale);
      else if (at === tones.light) pc.set(x, y, scaleLight);
    }
  }

  // Lateral line; the edge of the gill cover, lit behind; rays of the fins.
  polyOver(pc, [[X(33.5), Y(-4.2)], [X(27), Y(-4.4)], [X(21), Y(-3)], [X(15.5), Y(-0.8)]], tones.shadow);
  polyOver(pc, [[X(35.5), Y(-5.5)], [X(34), Y(-1.5)], [X(34.5), Y(2.5)], [X(36), Y(5)]], tones.shadow);
  polyOver(pc, [[X(36.5), Y(-5.5)], [X(35), Y(-1.5)], [X(35.5), Y(2.5)], [X(37), Y(5)]], tones.highlight);
  for (const x of [27.5, 29.5, 31.5, 33.5]) lineOver(pc, X(x), Y(-7), X(x - 0.5), Y(-12 + droop + Math.abs(x - 30) * 0.3), tones.dark);
  for (const x of [19, 21.5, 24]) lineOver(pc, X(x), Y(-6.5), X(x - 1), Y(-9.5 + droop), tones.dark);
  for (const x of [19.5, 22]) lineOver(pc, X(x), Y(6), X(x - 0.5), Y(9 - droop / 2), tones.dark);
  lineOver(pc, X(10), Y(-1.5), X(5), Y(-6.5 + beat), tones.dark);
  lineOver(pc, X(10), Y(1.5), X(5), Y(6.5 + beat), tones.dark);
  lineOver(pc, X(10), cy, X(6), Y(beat / 2), tones.accentLight);

  // Pectoral fin over the flank, behind the gill cover, pointing back and down; it flaps as it swims.
  const fin: Point[] = [[X(33.5), Y(0.5)], [X(28.5 - flap), Y(3 + flap)], [X(30), Y(4.5 + flap)], [X(33.5), Y(2.5)]];
  fillPolygon(pc, fin, tones.accent);
  polyOver(pc, [fin[3], fin[2], fin[1]], PIXEL_OUTLINE);
  lineOver(pc, X(33), Y(1.2), X(29.5 - flap), Y(3.2 + flap), tones.accentLight);

  // Eye ringed in the accent colour, nostril, mouth (open to eat, with a pellet in front).
  eye(pc, X(38.5), Y(-4), k, true, tones.accent);
  over(pc, X(42.5), Y(-2.5), tones.deep);
  lineOver(pc, X(44.5), Y(1.5), X(41.5), Y(2.5), PIXEL_OUTLINE);
  if (eating) {
    dot(pc, X(45), Y(1.5), EMPTY);
    dot(pc, X(44), Y(1.5), PIXEL_OUTLINE);
    if (phase) for (const [x, y] of [[47, 1], [48, 1], [47, 2], [48, 2]]) dot(pc, X(x), Y(y), PIXEL_OUTLINE);
  }
};

/**
 * A squid in profile (31×21): a mantle edged along its whole length by a rippling fin (a bigfin reef squid), dotted
 * with chromatophores and lit along its back, a head with a big eye in its socket and arms with pale suckers that
 * trail, wave and spread to eat.
 */
const paintSquid: Painter = ({ pc, k, dx, frame, tones }) => {
  const { animation, phase } = frame;
  const X = (x: number) => x * k + dx;
  const Y = (y: number) => y * k;
  const squeeze = animation === 'moving' && phase ? 0.8 : 1;
  const sag = animation === 'sick' ? 0.8 : 0;
  const cy = 8 + sag;

  fillLit(pc, X(8.5), Y(cy), 7.8 * k, 5 * squeeze * k, (_nx, ny) => (ny < -0.25 ? tones.accentLight : ny > 0.45 ? tones.dark : tones.accent));
  pc.fillEllipse(X(3), Y(cy), 1.6 * k, 4 * squeeze * k, tones.accent);
  fillShaded(pc, X(9), Y(cy), 6.5 * k, 3 * squeeze * k, tones);
  fillShaded(pc, X(15.5), Y(cy), 2.2 * k, 2.6 * k, tones);
  pc.outline(PIXEL_OUTLINE);

  // Ribs of the fin, rippling in turn; chromatophores; the sheen along the back.
  for (let x = 2.5; x <= 14; x += 1.5) {
    const ripple = (Math.round(x * 2) + phase) % 2 ? 0.3 : 0;
    lineOver(pc, X(x), Y(cy - 3 * squeeze), X(x - 0.6), Y(cy - (4.6 - ripple) * squeeze), tones.accentLight);
    lineOver(pc, X(x), Y(cy + 3 * squeeze), X(x - 0.6), Y(cy + (4.6 - ripple) * squeeze), tones.dark);
  }
  for (let y = Math.floor(Y(cy - 3)); y <= Y(cy + 3); y++) {
    for (let x = Math.floor(X(3)); x <= X(15); x++) {
      const nx = (x + 0.5 - X(9)) / (6.5 * k);
      const ny = (y + 0.5 - Y(cy)) / (3 * squeeze * k);
      if (nx * nx + ny * ny > 0.7) continue;
      const g = grain(x - Math.round(dx), y);
      if (g < 0.09) over(pc, x, y, tones.accent);
      else if (g < 0.12) over(pc, x, y, tones.dark);
    }
  }
  lineOver(pc, X(4), Y(cy - 2 * squeeze), X(13), Y(cy - 2.3 * squeeze), tones.highlight);
  eye(pc, X(14.6), Y(cy - 1.4), k, true, tones.shadow);

  // Arms, thick at the head and thin at the tips, with suckers along their undersides.
  const wave = phase ? 1 : -1;
  const spread = animation === 'eating' ? 2 : animation === 'moving' ? 0 : 1;
  for (let arm = 0; arm < 4; arm++) {
    const y = cy - 1.5 + arm;
    const end: Point = [X(23.4), Y(y + (arm - 1.5) * spread + (arm % 2 ? wave : -wave))];
    pc.line(X(17), Y(y), end[0], end[1], Math.max(1, Math.round(0.9 * k)), 1, tones.dark);
    for (let t = 0.2; t < 0.9; t += 0.25) over(pc, X(17) + (end[0] - X(17)) * t, Y(y) + (end[1] - Y(y)) * t + 0.4, tones.accentLight);
  }
};

/**
 * Bivalves (31×21) open a little to feed, showing the pale mantle: a clam has radial ridges and growth rings round its
 * umbo, an oyster a rough, frilled shell of layers. A snail's shell (`spiral`) rides on its foot: shaded, mottled in
 * its accent colour, its suture wound round to the apex, the aperture dark, two tentacles feeling ahead.
 */
const paintShell: Painter = ({ pc, k, dx, frame, tones }, { shell = 'clam' }) => {
  const { animation, phase } = frame;
  const X = (x: number) => x * k + dx;
  const Y = (y: number) => y * k;
  const open = animation === 'eating' || (animation === 'moving' && phase === 1);
  if (shell === 'spiral') {
    const stretch = animation === 'moving' ? phase : 0;
    fillLit(pc, X(13 + stretch), Y(13), (8 + stretch) * k, 1.6 * k, (_nx, ny, _r2, x, y) => (ny + dither(x, y, 0.15) < 0 ? tones.highlight : tones.light));
    fillShaded(pc, X(11), Y(8), 6 * k, 5 * k, tones);
    pc.outline(PIXEL_OUTLINE);
    // Mottling in small blotches, the suture wound from the lip to the apex, the aperture and a glint.
    const blotch = Math.max(2, Math.round(0.75 * k));
    for (let y = Math.floor(Y(3)); y <= Y(13); y++) {
      for (let x = Math.floor(X(5)); x <= X(17); x++) {
        const nx = (x + 0.5 - X(11)) / (6 * k);
        const ny = (y + 0.5 - Y(8)) / (5 * k);
        if (nx * nx + ny * ny < 0.8 && grain(Math.floor((x - Math.round(dx)) / blotch), Math.floor(y / blotch)) < 0.24) over(pc, x, y, tones.accent);
      }
    }
    const turns = Math.ceil(160 * k);
    for (let i = 0; i <= turns; i++) {
      const t = i / turns;
      const angle = t * Math.PI * 2 * 2.3;
      const r = 0.5 + t * 4.4;
      over(pc, X(11 + Math.cos(angle) * r * 0.95), Y(8 + Math.sin(angle) * r * 0.8), tones.deep);
    }
    lineOver(pc, X(14.5), Y(10.6), X(16.4), Y(11.6), tones.deep);
    lineOver(pc, X(7.6), Y(5.2), X(9.6), Y(4.2), tones.highlight);
    if (animation !== 'sick') {
      pc.line(X(20 + stretch), Y(12), X(22 + stretch), Y(9), 1, 1, PIXEL_OUTLINE);
      pc.line(X(19 + stretch), Y(12), X(20.2 + stretch), Y(9.6), 1, 1, PIXEL_OUTLINE);
    }
    return;
  }
  const oyster = shell === 'oyster';
  const lobes: [number, number, number, number][] = oyster ? [[10, 10, 7, 4], [15, 9, 5, 4], [8, 12, 4, 3]] : [[12, 10, 8, 5]];
  for (const [cx, cy, rx, ry] of lobes) fillShaded(pc, X(cx), Y(cy), rx * k, ry * k, tones);
  pc.outline(PIXEL_OUTLINE);
  if (oyster) {
    // Rough layers: a frilled ring inside each lobe, flecks of light and shadow, and its ridges.
    for (const [cx, cy, rx, ry] of lobes) {
      const around = 12 * Math.ceil(3 * k);
      for (let a = 0; a < around; a++) {
        const angle = (a / around) * Math.PI * 2;
        const frill = Math.floor((a * 48) / around) % 3 === 0 ? 0.6 : 0.72;
        over(pc, X(cx + Math.cos(angle) * rx * frill), Y(cy + Math.sin(angle) * ry * frill), tones.shadow);
      }
    }
    for (let y = Math.floor(Y(5)); y <= Y(15); y++) {
      for (let x = Math.floor(X(3)); x <= X(20); x++) {
        const g = grain(x - Math.round(dx), y);
        if (g < 0.08) over(pc, x, y, tones.deep);
        else if (g > 0.93) over(pc, x, y, tones.highlight);
      }
    }
    for (let ridge = -2; ridge <= 2; ridge++) lineOver(pc, X(12), Y(14), X(12 + ridge * 3), Y(7), tones.accent);
  } else {
    // Radial ridges from the umbo and growth rings round it, each lit on its upper side.
    for (let ridge = -3; ridge <= 3; ridge++) {
      const ex = ridge * 2.3;
      lineOver(pc, X(12 + ex * 0.22), Y(7), X(12 + ex), Y(10 + 4.4 * Math.sqrt(Math.max(0, 1 - (ex / 8) ** 2))), tones.accent);
    }
    const steps = 48 * Math.ceil(k / 1.3);
    for (const ring of [0.8, 0.6, 0.4]) {
      for (let a = -steps / 4; a <= (steps * 5) / 4; a++) {
        const angle = (a / steps) * Math.PI;
        const x = X(12 + Math.cos(angle) * 8 * ring);
        const y = Y(10 - 5 * (1 - ring) + Math.sin(angle) * 5 * ring);
        if (y < Y(6.5)) continue;
        over(pc, x, y, tones.shadow);
        over(pc, x, y - 1, tones.light);
      }
    }
    lineOver(pc, X(10.4), Y(6), X(11.6), Y(5.6), tones.highlight);
  }
  if (open) {
    pc.line(X(6), Y(11), X(18), Y(11), 1, 1, PIXEL_OUTLINE);
    lineOver(pc, X(7), Y(11) + 1, X(17), Y(11) + 1, tones.accentLight);
  }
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
 * old shell it is crawling out of left behind it, at `scale` of its full size.
 */
export function paintSeafood(species: SeafoodSpecies, frame: SpriteFrame, scale = 1): PixelCanvas {
  const painter = PAINTERS[species.visual.painter] ?? paintFish;
  const at = snapScale(scale);
  const { w, h } = spriteSize(species, at);
  const k = fullOf(species).k * at;
  const pc = new PixelCanvas(w, h);
  painter({ pc, k, dx: 0, frame, tones: tonesOf(species, frame) }, species.visual);
  if (frame.animation === 'molting') {
    const ghost = new PixelCanvas(w, h);
    painter({ pc: ghost, k, dx: -Math.round(w / 8), frame: { ...frame, animation: 'idle' }, tones: tonesOf(species, frame, GHOST) }, species.visual);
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

/** A frame as a small canvas, painted once per species, frame and size (`scale` of the full size). */
export function seafoodSprite(species: SeafoodSpecies, frame: SpriteFrame, scale = 1): HTMLCanvasElement {
  const at = snapScale(scale);
  const key = `${species.id}|${frame.animation}|${frame.phase}|${frame.clawless ? 1 : 0}|${at}`;
  let canvas = CANVASES.get(key);
  if (!canvas) {
    canvas = toCanvas(paintSeafood(species, frame, at));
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
