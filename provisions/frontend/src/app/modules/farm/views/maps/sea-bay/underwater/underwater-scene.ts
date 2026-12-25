import { Crab, SeafoodMotion } from '@aquaculture/index';
import { SeaTileView } from '@state/index';
import { seafoodSprite, spriteSize } from '../art/seafood-painter';

/** The scene is drawn at this size in art pixels and scaled up, pixelated, by CSS. */
export const SCENE_W = 320;
export const SCENE_H = 180;
const SEABED_Y = 146;
/** Animals drawn for a batch; the info card gives the real count. */
export const MAX_DRAWN = 16;
/** How long a batch counts as just fed, for the eating animation. */
const FED_MS = 4000;
const FRAME_MS = 240;
/** Drawn size of a grown animal, times its sprite. Shrimp (`school`) and crabs (`walk`) are painted at their drawn size. */
const DRAWN_SCALE: Record<SeafoodMotion, number> = { school: 1, walk: 1, swim: 1.2, jet: 1.1, sessile: 0.9, crawl: 0.85 };

interface Critter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Faces left. */
  flip: boolean;
  /** 0..1, its own place in the school or on the seabed. */
  seed: number;
  /** Time of its next dart (squid). */
  nextJet: number;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  speed: number;
}

/** A stable 0..1 number per index and salt. */
export function seeded(index: number, salt: number): number {
  const x = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function px(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function disc(ctx: CanvasRenderingContext2D, color: string, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = -ry; y <= ry; y++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
    px(ctx, color, cx - half, cy + y, half * 2 + 1, 1);
  }
}

/**
 * The Underwater View of one tile, on a canvas: water that darkens with depth, light rays, the seabed with rocks and
 * coral, bubbles (more with an aerator), the tile's equipment, the animals, and murk when the water is dirty. The
 * animals move the way their species does (`visual.motion`), are drawn at the size of their growth stage, and play the
 * animation their model gives each of them. It reads the same `SeaTileView` as the grid, so both always agree.
 */
export class UnderwaterScene {
  private readonly _ctx: CanvasRenderingContext2D | null;
  private _view: SeaTileView | null = null;
  private _critters: Critter[] = [];
  private _bubbles: Bubble[] = [];
  private _background: HTMLCanvasElement | null = null;
  private _last = 0;
  private _frame: number | null = null;

  constructor(
    private readonly _canvas: HTMLCanvasElement,
    private readonly _clock: () => number = () => Date.now(),
  ) {
    _canvas.width = SCENE_W;
    _canvas.height = SCENE_H;
    this._ctx = _canvas.getContext('2d');
    if (this._ctx) this._ctx.imageSmoothingEnabled = false;
  }

  public get critters(): readonly Critter[] {
    return this._critters;
  }

  public get running(): boolean {
    return this._frame !== null;
  }

  /** Shows a tile; the animals stay where they are while it is the same batch. */
  public setView(view: SeaTileView | null): void {
    const before = this._view;
    this._view = view;
    const drawn = view?.batch ? Math.min(MAX_DRAWN, view.count) : 0;
    const sameBatch = before?.index === view?.index && before?.batch?.stockedAt === view?.batch?.stockedAt;
    if (!sameBatch) this._critters = [];
    while (this._critters.length > drawn) this._critters.pop();
    while (this._critters.length < drawn) this._critters.push(this._spawn(this._critters.length));
    const bubbles = view?.aerated ? 26 : 10;
    while (this._bubbles.length < bubbles) this._bubbles.push(this._bubble(this._bubbles.length, true));
    this._bubbles.length = bubbles;
  }

  /** Runs the animation with `requestAnimationFrame`; call it outside the Angular zone. */
  public start(): void {
    if (this._frame !== null) return;
    this._last = performance.now();
    const loop = (time: number) => {
      const dt = Math.min(0.1, (time - this._last) / 1000);
      this._last = time;
      this.step(dt);
      this.draw();
      this._frame = requestAnimationFrame(loop);
    };
    this._frame = requestAnimationFrame(loop);
  }

  public stop(): void {
    if (this._frame !== null) cancelAnimationFrame(this._frame);
    this._frame = null;
  }

  /** Moves the animals and bubbles by `dt` seconds. */
  public step(dt: number): void {
    const t = this._clock() / 1000;
    const motion = this._view?.species?.visual.motion ?? 'swim';
    this._critters.forEach((critter, index) => this._move(critter, index, motion, dt, t));
    for (const [index, bubble] of this._bubbles.entries()) {
      bubble.y -= bubble.speed * dt;
      bubble.x += Math.sin(t * 2 + index) * 4 * dt;
      if (bubble.y < -4) Object.assign(bubble, this._bubble(index, false));
    }
  }

  /** Draws one frame. */
  public draw(): void {
    const ctx = this._ctx;
    if (!ctx) return;
    const now = this._clock();
    ctx.drawImage(this._backgroundCanvas(), 0, 0);
    this._rays(ctx, now / 1000);
    this._equipment(ctx);
    this._animals(ctx, now);
    for (const bubble of this._bubbles) {
      disc(ctx, 'rgba(220, 245, 255, 0.75)', bubble.x, bubble.y, bubble.r, bubble.r);
      px(ctx, '#ffffff', bubble.x - bubble.r / 2, bubble.y - bubble.r / 2, 1, 1);
    }
    const dirt = this._view ? 100 - this._view.water.cleanliness : 0;
    if (dirt > 0) {
      ctx.fillStyle = `rgba(86, 104, 40, ${Math.min(0.55, dirt / 160)})`;
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
    }
  }

  // ------------------------------------------------------------ motion

  private _spawn(index: number): Critter {
    const seed = seeded(index, 1);
    const motion = this._view?.species?.visual.motion ?? 'swim';
    const onFloor = motion === 'walk' || motion === 'sessile' || motion === 'crawl';
    return {
      x: 24 + seed * (SCENE_W - 48),
      y: onFloor ? SEABED_Y + 4 + seeded(index, 2) * 20 : 30 + seeded(index, 2) * 100,
      vx: 0,
      vy: 0,
      flip: seeded(index, 3) < 0.5,
      seed,
      nextJet: seeded(index, 4) * 2,
    };
  }

  private _move(critter: Critter, index: number, motion: SeafoodMotion, dt: number, t: number): void {
    const moving = this._animation(index, this._clock()) === 'moving';
    switch (motion) {
      case 'school': {
        // The school drifts as one; each shrimp keeps its place in it.
        const cx = SCENE_W / 2 + Math.sin(t * 0.3) * 100;
        const cy = 78 + Math.sin(t * 0.47) * 26;
        const angle = critter.seed * Math.PI * 2;
        const tx = cx + Math.cos(angle) * (18 + critter.seed * 30);
        const ty = cy + Math.sin(angle) * (10 + critter.seed * 16);
        critter.vx += (tx - critter.x) * 2 * dt - critter.vx * dt;
        critter.vy += (ty - critter.y) * 2 * dt - critter.vy * dt;
        break;
      }
      case 'swim':
        critter.vx = (critter.flip ? -1 : 1) * (16 + critter.seed * 14);
        critter.vy = Math.sin(t * 1.3 + index) * 4;
        break;
      case 'jet':
        if (t > critter.nextJet) {
          critter.vx = (critter.flip ? -1 : 1) * 70;
          critter.vy = (seeded(index, Math.floor(t)) - 0.5) * 30;
          critter.nextJet = t + 1.5 + critter.seed * 2;
        }
        critter.vx *= Math.max(0, 1 - 1.8 * dt);
        critter.vy *= Math.max(0, 1 - 1.8 * dt);
        break;
      case 'walk':
      case 'crawl':
        critter.vx = moving ? (critter.flip ? -1 : 1) * (motion === 'walk' ? 18 : 4) : 0;
        critter.vy = 0;
        break;
      case 'sessile':
        critter.vx = 0;
        critter.vy = 0;
        break;
    }
    critter.x += critter.vx * dt;
    critter.y += critter.vy * dt;
    if (motion === 'swim') {
      if (critter.x > SCENE_W + 20) critter.x = -20;
      if (critter.x < -20) critter.x = SCENE_W + 20;
    } else if (critter.x < 14 || critter.x > SCENE_W - 14) {
      critter.x = Math.max(14, Math.min(SCENE_W - 14, critter.x));
      if (motion !== 'school') critter.flip = !critter.flip;
      critter.vx = -critter.vx;
    }
    critter.y = Math.max(16, Math.min(SCENE_H - 8, critter.y));
    if (Math.abs(critter.vx) > 1) critter.flip = critter.vx < 0;
  }

  private _bubble(index: number, anywhere: boolean): Bubble {
    const aerator = this._view?.aerated && index % 2 === 0;
    return {
      x: aerator ? 268 + seeded(index, 5) * 8 : 10 + seeded(index, 6) * (SCENE_W - 20),
      y: anywhere ? seeded(index, 7) * SCENE_H : SEABED_Y + 6,
      r: 1 + Math.floor(seeded(index, 8) * 2),
      speed: 14 + seeded(index, 9) * 18,
    };
  }

  // ------------------------------------------------------------ drawing

  private _animation(index: number, now: number) {
    const view = this._view;
    if (!view?.batch || !view.model) return 'idle';
    return view.model.animationOf(view.batch, { now, index, fed: now - view.batch.fedAt < FED_MS });
  }

  private _animals(ctx: CanvasRenderingContext2D, now: number): void {
    const view = this._view;
    if (!view?.species || !view.model || !view.batch) return;
    const motion = view.species.visual.motion;
    const scale = DRAWN_SCALE[motion] * (view.stage?.size ?? 1);
    const size = spriteSize(view.species);
    const w = Math.max(6, Math.round(size.w * scale));
    const h = Math.max(4, Math.round(size.h * scale));
    const clawless = view.model instanceof Crab ? view.model.clawless(view.batch) : 0;
    // Draw back to front: the ones lower in the water are nearer.
    const order = this._critters.map((critter, index) => ({ critter, index })).sort((a, b) => a.critter.y - b.critter.y);
    for (const { critter, index } of order) {
      const animation = this._animation(index, now);
      const phase = (Math.floor(now / FRAME_MS) + index) % 2 === 0 ? 0 : 1;
      const sprite = seafoodSprite(view.species, { animation, phase, clawless: index < clawless });
      ctx.save();
      ctx.translate(Math.round(critter.x), Math.round(critter.y));
      if (critter.flip) ctx.scale(-1, 1);
      ctx.drawImage(sprite, -Math.round(w / 2), -h, w, h);
      ctx.restore();
    }
  }

  private _rays(ctx: CanvasRenderingContext2D, t: number): void {
    for (let ray = 0; ray < 4; ray++) {
      const sway = Math.sin(t * 0.4 + ray * 1.7) * 14;
      const x = 40 + ray * 78 + sway;
      ctx.fillStyle = `rgba(255, 255, 230, ${0.08 + 0.05 * Math.sin(t * 0.9 + ray)})`;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 22, 0);
      ctx.lineTo(x + 52 + sway, SEABED_Y);
      ctx.lineTo(x + 10 + sway, SEABED_Y);
      ctx.closePath();
      ctx.fill();
    }
  }

  private _equipment(ctx: CanvasRenderingContext2D): void {
    const view = this._view;
    if (view?.sheltered) {
      for (const [x, y] of [[54, SEABED_Y + 10], [72, SEABED_Y + 10], [63, SEABED_Y + 2]]) {
        disc(ctx, '#2a0f24', x, y, 8, 6);
        disc(ctx, '#c27a4a', x, y, 7, 5);
        disc(ctx, '#3a2418', x, y, 4, 3);
      }
    }
    if (view?.aerated) {
      px(ctx, '#2a0f24', 262, SEABED_Y + 8, 22, 7);
      px(ctx, '#8a93a3', 263, SEABED_Y + 9, 20, 5);
      px(ctx, '#d5dae2', 264, SEABED_Y + 9, 8, 1);
    }
  }

  private _backgroundCanvas(): HTMLCanvasElement {
    if (this._background) return this._background;
    const canvas = document.createElement('canvas');
    canvas.width = SCENE_W;
    canvas.height = SCENE_H;
    const ctx = canvas.getContext('2d');
    this._background = canvas;
    if (!ctx) return canvas;
    // Water in bands, lighter near the surface.
    const bands = ['#3aa6cf', '#3296c2', '#2a85b3', '#2375a3', '#1d6692', '#185880'];
    bands.forEach((color, i) => px(ctx, color, 0, (i * SEABED_Y) / bands.length, SCENE_W, SEABED_Y / bands.length + 1));
    // The seabed: a wavy sand line with grains.
    for (let x = 0; x < SCENE_W; x++) {
      const top = SEABED_Y + Math.round(Math.sin(x / 23) * 3 + Math.sin(x / 7) * 1);
      px(ctx, '#c9a96a', x, top, 1, SCENE_H - top);
      px(ctx, '#e3c98e', x, top, 1, 2);
    }
    for (let i = 0; i < 160; i++) {
      px(ctx, i % 3 ? '#b08f55' : '#efd9a6', seeded(i, 11) * SCENE_W, SEABED_Y + 4 + seeded(i, 12) * 30, 1, 1);
    }
    // Rocks.
    for (const [x, rx, ry] of [[24, 16, 9], [150, 10, 6], [300, 20, 11]]) {
      disc(ctx, '#2a0f24', x, SEABED_Y + 4, rx + 1, ry + 1);
      disc(ctx, '#5d6670', x, SEABED_Y + 4, rx, ry);
      disc(ctx, '#7c8691', x - rx / 3, SEABED_Y + 1, rx / 2, ry / 2);
    }
    // Coral: branching pink and orange.
    const coral = (x: number, color: string, height: number) => {
      px(ctx, color, x, SEABED_Y - height, 3, height);
      px(ctx, color, x - 6, SEABED_Y - height * 0.7, 3, height * 0.5);
      px(ctx, color, x - 6, SEABED_Y - height * 0.3, 8, 2);
      px(ctx, color, x + 6, SEABED_Y - height * 0.8, 3, height * 0.55);
      px(ctx, color, x + 2, SEABED_Y - height * 0.3, 7, 2);
    };
    coral(100, '#e8694f', 22);
    coral(210, '#f39ac0', 16);
    coral(244, '#f4a63c', 26);
    // Seaweed.
    for (const x of [8, 128, 186, 312]) {
      for (let y = 0; y < 30; y++) px(ctx, y % 6 < 3 ? '#3f8f4a' : '#5fae5a', x + Math.round(Math.sin(y / 4) * 2), SEABED_Y - y, 2, 1);
    }
    return canvas;
  }
}
