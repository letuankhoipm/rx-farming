/**
 * Painters of the Underwater View's decorations, in canvas pixels (the scene draws at twice its art size, so each is
 * finer than the animals' art pixels): rocks shaded from the top left with moss and barnacles, four kinds of coral,
 * four kinds of seaweed and the seabed's sand, pebbles, shells and starfish. Each painter is deterministic: the same
 * call always paints the same thing.
 */

/** A stable 0..1 number per index and salt. */
export function seeded(index: number, salt: number): number {
  const x = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Draws square pixels and shapes made of them on a canvas, in canvas pixels. */
export class Pen {
  constructor(public readonly ctx: CanvasRenderingContext2D) {}

  public px(color: string, x: number, y: number, w = 1, h = 1): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }

  public disc(color: string, cx: number, cy: number, rx: number, ry: number): void {
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    for (let y = -Math.round(ry); y <= Math.round(ry); y++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
      this.ctx.rect(Math.round(cx - half), Math.round(cy + y), half * 2 + 1, 1);
    }
    this.ctx.fill();
  }

  /** A line of square pixels `width` thick from (x0, y0) to (x1, y1). */
  public line(color: string, x0: number, y0: number, x1: number, y1: number, width = 1): void {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.ctx.rect(Math.round(x0 + (x1 - x0) * t - width / 2), Math.round(y0 + (y1 - y0) * t - width / 2), Math.max(1, Math.round(width)), Math.max(1, Math.round(width)));
    }
    this.ctx.fill();
  }
}

// ------------------------------------------------------------ rocks

/** Tones of a rock from lit to deep shadow, its outline, and its moss. */
const ROCK_TONES = [
  ['#9aa3ab', '#7d8790', '#626b75', '#4b525c'],
  ['#a39684', '#867966', '#6a5f50', '#51483d'],
  ['#8d9aa0', '#6f7d85', '#56626a', '#414b52'],
];
const ROCK_OUTLINE = '#2a0f24';
const MOSS = ['#5f9e4f', '#4a8442', '#79b45c'];

/**
 * A rock: an uneven lump (its outline wobbles with the angle), shaded in four tones lit from the top left, outlined, with
 * moss on top and barnacles on the sides, and a soft shadow on the sand below.
 */
export function paintRock(pen: Pen, cx: number, base: number, rx: number, ry: number, seed: number, tone = 0): void {
  const tones = ROCK_TONES[tone % ROCK_TONES.length];
  const cy = base - ry * 0.75;
  const s1 = seeded(seed, 1) * 6.28;
  const s2 = seeded(seed, 2) * 6.28;
  const radius = (angle: number) => 1 + 0.13 * Math.sin(3 * angle + s1) + 0.08 * Math.sin(5 * angle + s2);
  const inside = (x: number, y: number) => {
    const nx = (x - cx) / rx;
    const ny = (y - cy) / ry;
    return nx * nx + ny * ny <= radius(Math.atan2(ny, nx)) ** 2 && y <= base;
  };
  pen.ctx.globalAlpha = 0.28;
  pen.disc('#3a2a20', cx + rx * 0.15, base + 1, rx * 1.1, Math.max(2, ry * 0.22));
  pen.ctx.globalAlpha = 1;
  for (let y = Math.floor(cy - ry * 1.3); y <= base; y++) {
    for (let x = Math.floor(cx - rx * 1.3); x <= Math.ceil(cx + rx * 1.3); x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || (!inside(x, y + 1) && y < base);
      if (edge) {
        pen.px(ROCK_OUTLINE, x, y);
        continue;
      }
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const light = -nx * 0.55 - ny * 0.85 + (seeded(x * 7 + y, seed) - 0.5) * 0.35;
      const tone = light > 0.45 ? 0 : light > -0.1 ? 1 : light > -0.6 ? 2 : 3;
      let color = tones[tone];
      // Moss grows on the lit top.
      if (ny < -0.35 && seeded(x * 13 + y * 3, seed + 5) < 0.55 - ny * 0.3) color = MOSS[Math.floor(seeded(x, y + seed) * MOSS.length)];
      pen.px(color, x, y);
    }
  }
  // Barnacles: little pale cones with a dark mouth on the shaded side.
  const barnacles = 2 + Math.floor(seeded(seed, 3) * 4);
  for (let i = 0; i < barnacles; i++) {
    const angle = 0.2 + seeded(seed, 10 + i) * 1.6;
    const bx = Math.round(cx + Math.cos(angle) * rx * 0.62);
    const by = Math.round(cy + Math.sin(angle) * ry * 0.55);
    if (!inside(bx, by)) continue;
    pen.px('#e6e0cf', bx - 1, by, 3, 2);
    pen.px('#c8bfa8', bx - 1, by + 1, 3, 1);
    pen.px('#3a3030', bx, by, 1, 1);
  }
}

// ------------------------------------------------------------ coral

/** Staghorn coral: a trunk that forks again and again, lighter at the growing tips. */
export function paintBranchCoral(pen: Pen, x: number, base: number, height: number, color: string, tip: string, seed: number): void {
  const grow = (x0: number, y0: number, angle: number, length: number, width: number, depth: number, index: number): void => {
    const x1 = x0 + Math.cos(angle) * length;
    const y1 = y0 - Math.sin(angle) * length;
    pen.line(ROCK_OUTLINE, x0, y0, x1, y1, width + 2);
    pen.line(color, x0, y0, x1, y1, width);
    if (depth === 0 || length < 3) {
      pen.px(tip, x1 - width / 2, y1 - width / 2, width, width + 1);
      return;
    }
    const spread = 0.35 + seeded(seed, index) * 0.3;
    grow(x1, y1, angle + spread, length * 0.72, Math.max(2, width - 1), depth - 1, index * 2 + 1);
    grow(x1, y1, angle - spread * 0.9, length * 0.68, Math.max(2, width - 1), depth - 1, index * 2 + 2);
  };
  grow(x, base, Math.PI / 2, height * 0.4, 4, 3, 1);
}

/** Brain coral: a dome with winding grooves, outlined, shaded at its foot. */
export function paintBrainCoral(pen: Pen, cx: number, base: number, r: number, color: string, groove: string): void {
  const ry = r * 0.75;
  const dome = (rx: number, rh: number, paint: (x: number, y: number) => void) => {
    for (let y = -Math.round(rh); y <= 0; y++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (rh * rh))));
      for (let x = -half; x <= half; x++) paint(x, y);
    }
  };
  dome(r + 1, ry + 1, (x, y) => pen.px(ROCK_OUTLINE, cx + x, base + y));
  dome(r, ry, (x, y) => {
    const maze = Math.sin(x * 0.85 + Math.sin(y * 0.7) * 2.2) + Math.sin(y * 0.9 + x * 0.2);
    const foot = y > -ry * 0.3;
    pen.px(maze > 1.05 || (foot && maze > 0.2) ? groove : color, cx + x, base + y);
  });
  pen.ctx.globalAlpha = 0.35;
  pen.px('#ffffff', cx - r * 0.5, base - ry * 0.8, r * 0.4, 1);
  pen.ctx.globalAlpha = 1;
}

/** Sea fan: a flat lattice of thin branches spread from a short stem. */
export function paintFanCoral(pen: Pen, x: number, base: number, height: number, color: string, seed: number): void {
  const stem = height * 0.18;
  pen.line(ROCK_OUTLINE, x, base, x, base - stem, 4);
  pen.line(color, x, base, x, base - stem, 2);
  const ribs = 9;
  const tips: [number, number][] = [];
  for (let i = 0; i < ribs; i++) {
    const angle = Math.PI * (0.15 + (0.7 * i) / (ribs - 1)) + (seeded(seed, i) - 0.5) * 0.12;
    const length = height * (0.75 + seeded(seed, i + 20) * 0.25);
    const tx = x + Math.cos(angle) * length * 0.75;
    const ty = base - stem - Math.sin(angle) * (length - stem);
    tips.push([tx, ty]);
    pen.line(color, x, base - stem, tx, ty, 1);
  }
  // Cross-links between neighbouring ribs make the lattice.
  for (let ring = 1; ring <= 4; ring++) {
    const t = ring / 5;
    for (let i = 0; i < ribs - 1; i++) {
      const [ax, ay] = tips[i];
      const [bx, by] = tips[i + 1];
      pen.line(color, x + (ax - x) * t, base - stem + (ay - base + stem) * t, x + (bx - x) * t, base - stem + (by - base + stem) * t, 1);
    }
  }
}

/** Tube coral (or sponges): a cluster of upright tubes of different heights with dark mouths. */
export function paintTubeCoral(pen: Pen, x: number, base: number, color: string, light: string, seed: number, tubes = 5): void {
  for (let i = 0; i < tubes; i++) {
    const tx = Math.round(x + (i - tubes / 2) * 5 + (seeded(seed, i) - 0.5) * 3);
    const h = 8 + Math.round(seeded(seed, i + 9) * 14);
    const w = 4;
    pen.px(ROCK_OUTLINE, tx - 1, base - h - 1, w + 2, h + 1);
    pen.px(color, tx, base - h, w, h);
    pen.px(light, tx, base - h, 1, h);
    pen.px(ROCK_OUTLINE, tx + 1, base - h, 2, 2);
  }
}

// ------------------------------------------------------------ seabed

/**
 * The seabed between `top` and `bottom`: sand lighter on its crest, wavy ripple marks, grains, then pebbles, shells and
 * starfish scattered on it. `width` and `top` are in canvas pixels; `wave` gives the sand line for each x.
 */
export function paintSeabed(pen: Pen, width: number, bottom: number, sandTop: (x: number) => number, seed: number, d: number): void {
  for (let x = 0; x < width; x++) {
    const top = Math.round(sandTop(x));
    pen.px('#c9a96a', x, top, 1, bottom - top);
    pen.px('#e8cf96', x, top, 1, d);
    pen.px('#d8bb7c', x, top + d, 1, d);
  }
  // Ripple marks left by the current.
  for (let row = 0; row < 6; row++) {
    const y0 = sandTop(0) + (8 + row * 6) * d;
    for (let x = 0; x < width; x += 2) {
      const y = Math.round(y0 + Math.sin(x / (9 * d) + row * 1.3) * 1.5 * d);
      if (y >= bottom || y <= sandTop(x) + d * 2) continue;
      if (seeded(x, row + seed) < 0.75) pen.px('#b8975c', x, y, 2, 1);
    }
  }
  for (let i = 0; i < width * 1.2; i++) {
    const x = seeded(i, seed + 11) * width;
    const y = sandTop(x) + 3 * d + seeded(i, seed + 12) * (bottom - sandTop(x));
    pen.px(i % 3 ? '#b08f55' : '#f2dcab', x, y, 1, 1);
  }
  const pebbleColors = ['#8a8580', '#a39a8f', '#6e6a66', '#9b8065'];
  for (let i = 0; i < 26; i++) {
    const x = seeded(i, seed + 21) * width;
    const y = sandTop(x) + 4 * d + seeded(i, seed + 22) * (bottom - sandTop(x) - 6 * d);
    const r = d * (0.8 + seeded(i, seed + 23) * 1.4);
    pen.disc('#4a3c30', x, y + 1, r + 1, r * 0.7 + 1);
    pen.disc(pebbleColors[i % pebbleColors.length], x, y, r, r * 0.7);
    pen.px('#e8e2d6', x - r * 0.4, y - r * 0.4, 1, 1);
  }
  for (let i = 0; i < 9; i++) {
    const x = seeded(i, seed + 31) * width;
    const y = sandTop(x) + 6 * d + seeded(i, seed + 32) * (bottom - sandTop(x) - 9 * d);
    if (i % 2) paintClamShell(pen, x, y, d);
    else paintSpiralShell(pen, x, y, d);
  }
  const starColors = [
    ['#e8603c', '#ffa26b'],
    ['#c8424f', '#f07c86'],
    ['#f0a030', '#ffd27a'],
  ];
  for (let i = 0; i < 4; i++) {
    const x = seeded(i, seed + 41) * width;
    const y = sandTop(x) + 8 * d + seeded(i, seed + 42) * (bottom - sandTop(x) - 12 * d);
    const [body, spot] = starColors[i % starColors.length];
    paintStarfish(pen, x, y, 3.5 * d, body, spot, seeded(i, seed + 43) * 1.2);
  }
}

export function paintClamShell(pen: Pen, x: number, y: number, d: number): void {
  pen.disc('#5a4636', x, y, 3 * d, 2 * d);
  pen.disc('#efe2cc', x, y, 2.5 * d, 1.6 * d);
  for (let i = -2; i <= 2; i++) pen.px('#cdb89a', x + i * d, y - 1.4 * d, 1, 2.6 * d);
}

export function paintSpiralShell(pen: Pen, x: number, y: number, d: number): void {
  pen.disc('#5a3c2a', x, y, 2.5 * d, 2 * d);
  pen.disc('#e9b98a', x, y, 2 * d, 1.6 * d);
  pen.disc('#c98a5a', x + 0.5 * d, y, 1.2 * d, 1 * d);
  pen.px('#fff1dc', x - d, y - d, 1, 1);
}

export function paintStarfish(pen: Pen, x: number, y: number, r: number, body: string, spot: string, turn: number): void {
  for (let arm = 0; arm < 5; arm++) {
    const angle = turn + (arm / 5) * Math.PI * 2 - Math.PI / 2;
    pen.line(ROCK_OUTLINE, x, y, x + Math.cos(angle) * (r + 1), y + Math.sin(angle) * (r + 1) * 0.7, 3);
  }
  for (let arm = 0; arm < 5; arm++) {
    const angle = turn + (arm / 5) * Math.PI * 2 - Math.PI / 2;
    pen.line(body, x, y, x + Math.cos(angle) * r, y + Math.sin(angle) * r * 0.7, 2);
    pen.px(spot, x + Math.cos(angle) * r * 0.5, y + Math.sin(angle) * r * 0.35, 1, 1);
  }
  pen.px(spot, x, y, 1, 1);
}

// ------------------------------------------------------------ seaweed

export type SeaweedKind = 'kelp' | 'grass' | 'frond' | 'grape';

export interface Seaweed {
  kind: SeaweedKind;
  /** Root, in art pixels of the scene. */
  x: number;
  /** Height in art pixels. */
  height: number;
  /** 0..1, its own place in the swaying. */
  phase: number;
  /** In the foreground: drawn dark. */
  near?: boolean;
}

const WEED_COLORS: Record<SeaweedKind, [string, string, string]> = {
  kelp: ['#6b7a2e', '#8a9a3c', '#a8b24a'],
  grass: ['#3f8f4a', '#5fae5a', '#7fc86a'],
  frond: ['#a8304a', '#cf4f66', '#ee7a8a'],
  grape: ['#3f9a52', '#62bd5e', '#9be07a'],
};
const NEAR_COLORS: [string, string, string] = ['#0f2f36', '#16404a', '#1d4d58'];

/**
 * One plant, swaying: `sway(f)` is how far (canvas px) the plant is pushed at a fraction `f` (0 root .. 1 tip) of its
 * height, so the tips move most. `x` and `base` are its root in canvas pixels, `d` canvas pixels per art pixel.
 */
export function paintSeaweed(pen: Pen, weed: Seaweed, x: number, base: number, d: number, sway: (f: number) => number): void {
  const [dark, mid, light] = weed.near ? NEAR_COLORS : WEED_COLORS[weed.kind];
  const height = weed.height * d;
  const ctx = pen.ctx;
  const fill = (color: string, draw: () => void) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    draw();
    ctx.fill();
  };
  switch (weed.kind) {
    case 'kelp': {
      // A ribbon stem with blades on alternate sides and air bladders at their foot.
      fill(dark, () => {
        for (let i = 0; i < height; i++) ctx.rect(Math.round(x + sway(i / height)) - d, Math.round(base - i), 2 * d + 1, 1);
      });
      fill(mid, () => {
        for (let i = 0; i < height; i++) ctx.rect(Math.round(x + sway(i / height)) - d + 1, Math.round(base - i), 2 * d - 1, 1);
      });
      for (let blade = 1; blade * 7 * d < height; blade++) {
        const at = blade * 7 * d;
        const side = blade % 2 ? 1 : -1;
        const f = at / height;
        const bx = x + sway(f);
        fill(mid, () => {
          for (let j = 0; j < 6 * d; j++) ctx.rect(Math.round(bx + side * (d + j * 0.7)), Math.round(base - at - j * 0.9), 2 * d, d);
        });
        fill(light, () => ctx.rect(Math.round(bx + side * d), Math.round(base - at), d, d));
        fill('#c8b45a', () => ctx.rect(Math.round(bx) - (side < 0 ? d : 0), Math.round(base - at + d), d + 1, d + 1));
      }
      break;
    }
    case 'grass': {
      // A tuft of thin blades of different heights.
      for (let blade = 0; blade < 6; blade++) {
        const bh = height * (0.55 + seeded(blade, weed.phase * 100) * 0.45);
        const offset = (blade - 2.5) * 1.6 * d;
        fill(blade % 2 ? mid : dark, () => {
          for (let i = 0; i < bh; i++) ctx.rect(Math.round(x + offset + sway(i / height) * (0.8 + blade * 0.06)), Math.round(base - i), d, 1);
        });
        fill(light, () => ctx.rect(Math.round(x + offset + sway(bh / height)), Math.round(base - bh), d, d));
      }
      break;
    }
    case 'frond': {
      // Soft red fronds that fork near the top.
      const stems = 3;
      for (let s = 0; s < stems; s++) {
        const lean = (s - 1) * 2.2 * d;
        const sh = height * (0.7 + s * 0.12);
        fill(dark, () => {
          for (let i = 0; i < sh; i++) ctx.rect(Math.round(x + lean * (i / sh) + sway(i / height)), Math.round(base - i), d, 1);
        });
        for (let fork = 1; fork <= 3; fork++) {
          const at = sh * (0.35 + fork * 0.18);
          const f = at / height;
          const fx = x + lean * (at / sh) + sway(f);
          fill(mid, () => {
            for (let j = 0; j < 4 * d; j++) {
              ctx.rect(Math.round(fx + j * 0.8), Math.round(base - at - j), d, 1);
              ctx.rect(Math.round(fx - j * 0.8), Math.round(base - at - j), d, 1);
            }
          });
        }
        fill(light, () => ctx.rect(Math.round(x + lean + sway(sh / height)), Math.round(base - sh), d, d));
      }
      break;
    }
    case 'grape': {
      // Sea grapes: a low runner with stalks of round green beads.
      fill(dark, () => ctx.rect(Math.round(x - 5 * d), Math.round(base), 10 * d, d));
      for (let stalk = 0; stalk < 3; stalk++) {
        const sx = x + (stalk - 1) * 3.5 * d;
        const sh = height * (0.6 + seeded(stalk, weed.phase * 50) * 0.4);
        fill(dark, () => {
          for (let i = 0; i < sh; i++) ctx.rect(Math.round(sx + sway(i / height)), Math.round(base - i), 1, 1);
        });
        for (let bead = 2; bead * 2 * d < sh; bead++) {
          const at = bead * 2 * d;
          const bx = sx + sway(at / height) + (bead % 2 ? d : -d);
          fill(mid, () => ctx.rect(Math.round(bx - d / 2), Math.round(base - at - d / 2), d + 1, d + 1));
          fill(light, () => ctx.rect(Math.round(bx - d / 2), Math.round(base - at - d / 2), 1, 1));
        }
      }
      break;
    }
  }
}
