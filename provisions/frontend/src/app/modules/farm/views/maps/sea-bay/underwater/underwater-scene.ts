import { Crab, SeafoodMotion, SeafoodSpecies } from '@aquaculture/index';
import { SeaTileView } from '@state/index';
import { seafoodSprite, spriteSize } from '../art/seafood-painter';
import { SeaFxBudget, SeaFxQuality } from '../weather/sea-fx-quality';
import { css, mixRgb, SeaLook, SeaWeatherMix } from '../weather/sea-weather-look';
import {
  paintBrainCoral,
  paintBranchCoral,
  paintFanCoral,
  paintRock,
  paintSeabed,
  paintSeaweed,
  paintTubeCoral,
  Pen,
  Seaweed,
  seeded,
} from './underwater-decor';

export { seeded } from './underwater-decor';

/** The scene's art size: the animals move and are painted in these pixels, scaled up, pixelated, by CSS. */
export const SCENE_W = 320;
export const SCENE_H = 180;
/** Canvas pixels per art pixel: the decorations are painted at this finer grain. */
export const DENSITY = 2;
const SEABED_Y = 146;
/** Animals drawn for a batch; the info card gives the real count. */
export const MAX_DRAWN = 16;
/** How long a batch counts as just fed, for the eating animation. */
const FED_MS = 4000;
const FRAME_MS = 240;
/**
 * Drawn size of a grown animal, times its full-size sprite (and its species' `visual.drawnSize`). The sprites have 30%
 * more pixels across than the ones these sizes were set for, so each is divided by 1.3: grown shrimp (`school`) and
 * crabs (`walk`) at 0.65 of their old sprite, fish (`swim`) at its old size.
 */
const DRAWN_SCALE: Record<SeafoodMotion, number> = { school: 0.5, walk: 0.5, swim: 0.77, jet: 0.85, sessile: 0.69, crawl: 0.65 };

/** Drawn size of an animal of the tile, times its full-size sprite. */
export function drawnScale(view: Pick<SeaTileView, 'stage'>, species: SeafoodSpecies): number {
  return DRAWN_SCALE[species.visual.motion] * (species.visual.drawnSize ?? 1) * (view.stage?.size ?? 1);
}
/** Art pixels the cached layers reach past each side, room for the camera to drift. */
const MARGIN = 16;
/** How far each layer moves with the camera: the far reef least, the foreground most. */
export const PARALLAX = { far: 0.3, fish: 0.45, mid: 0.65, near: 1 } as const;
/** Marine snow drifting in the water, per quality. */
const PARTICLES: Record<SeaFxQuality, number> = { high: 40, low: 14 };
const SCHOOL = 11;

/** The top of the sand at art x. */
export function sandTop(x: number): number {
  return SEABED_Y + Math.sin(x / 23) * 3 + Math.sin(x / 7);
}

/** Plants of the scene; `rich` ones are left out in low quality, `near` ones stand in the foreground. */
const SEAWEED: readonly (Seaweed & { rich?: boolean })[] = [
  { kind: 'kelp', x: 10, height: 62, phase: 0.1 },
  { kind: 'grass', x: 44, height: 18, phase: 0.6 },
  { kind: 'frond', x: 84, height: 17, phase: 0.3, rich: true },
  { kind: 'kelp', x: 126, height: 48, phase: 0.8 },
  { kind: 'grape', x: 140, height: 12, phase: 0.45, rich: true },
  { kind: 'grass', x: 166, height: 22, phase: 0.2 },
  { kind: 'frond', x: 206, height: 20, phase: 0.7 },
  { kind: 'grass', x: 226, height: 15, phase: 0.9, rich: true },
  { kind: 'grape', x: 262, height: 13, phase: 0.15 },
  { kind: 'grass', x: 284, height: 20, phase: 0.55, rich: true },
  { kind: 'kelp', x: 309, height: 70, phase: 0.35 },
];

const NEAR_WEED: readonly Seaweed[] = [
  { kind: 'kelp', x: -4, height: 84, phase: 0.5, near: true },
  { kind: 'grass', x: 318, height: 30, phase: 0.25, near: true },
];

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

interface Mote {
  x: number;
  y: number;
  speed: number;
  size: number;
}

interface Layers {
  far: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  near: HTMLCanvasElement;
}

/**
 * The Underwater View of one tile, on a canvas painted at twice its art size: the water darkening with depth under a
 * shimmering surface, then, back to front, a far reef, light rays, a school of small fish, the seabed with rocks, coral,
 * pebbles, shells and starfish (cached layers that drift with the camera at different speeds: parallax), caustics on the
 * sand, swaying seaweed, the foreground, the tile's equipment, the animals, bubbles (more with an aerator) and marine
 * snow, and murk when the water is dirty. Every decoration is drawn before the animals, so none ever hides them.
 *
 * The weather of the bay (`SeaWeatherMix`) reaches down here: light rain dims the light and strengthens the current; a
 * storm makes the water dark and murky, the snow race and the plants swing. The animals move the way their species does
 * (`visual.motion`), are drawn at the size of their growth stage and play the animation their model gives each of them.
 * It reads the same `SeaTileView` as the grid, so both always agree.
 */
export class UnderwaterScene {
  private readonly _ctx: CanvasRenderingContext2D | null;
  private _view: SeaTileView | null = null;
  private _critters: Critter[] = [];
  private _bubbles: Bubble[] = [];
  private _motes: Mote[] = [];
  private _layers: Layers | null = null;
  private _quality: SeaFxQuality = 'high';
  private _budget: SeaFxBudget | null = null;
  private _look: SeaLook;
  private _last = 0;
  private _frame: number | null = null;

  constructor(
    private readonly _canvas: HTMLCanvasElement,
    private readonly _clock: () => number = () => Date.now(),
    private _mix: SeaWeatherMix = new SeaWeatherMix('clear'),
    private readonly _mixClock: () => number = () => performance.now(),
  ) {
    _canvas.width = SCENE_W * DENSITY;
    _canvas.height = SCENE_H * DENSITY;
    this._ctx = _canvas.getContext('2d');
    if (this._ctx) this._ctx.imageSmoothingEnabled = false;
    this._look = _mix.look(_mixClock());
    this._fillMotes();
  }

  public get critters(): readonly Critter[] {
    return this._critters;
  }

  public get running(): boolean {
    return this._frame !== null;
  }

  public get quality(): SeaFxQuality {
    return this._quality;
  }

  public get moteCount(): number {
    return this._motes.length;
  }

  public get look(): SeaLook {
    return this._look;
  }

  /** The weather the scene follows; the same mix as the sea surface, so the view opens on the weather it shows. */
  public setMix(mix: SeaWeatherMix): void {
    this._mix = mix;
    this._look = mix.look(this._mixClock());
  }

  public setQuality(quality: SeaFxQuality): void {
    if (quality === this._quality) return;
    this._quality = quality;
    this._fillMotes();
  }

  /** Draws at the budget's quality, and lets it step down while the animation runs (`auto`). */
  public setBudget(budget: SeaFxBudget): void {
    this._budget = budget;
    this.setQuality(budget.quality);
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
      if (this._budget?.frame(time - this._last)) this.setQuality(this._budget.quality);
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

  /** Moves the animals, bubbles and marine snow by `dt` seconds. */
  public step(dt: number): void {
    const t = this._clock() / 1000;
    const look = (this._look = this._mix.look(this._mixClock()));
    const motion = this._view?.species?.visual.motion ?? 'swim';
    this._critters.forEach((critter, index) => this._move(critter, index, motion, dt, t));
    for (const [index, bubble] of this._bubbles.entries()) {
      bubble.y -= bubble.speed * dt;
      bubble.x += (Math.sin(t * 2 + index) * 4 + (look.uwCurrent - 1) * 6) * dt;
      if (bubble.y < -4) Object.assign(bubble, this._bubble(index, false));
    }
    for (const [index, mote] of this._motes.entries()) {
      mote.x += (look.uwCurrent * 3 + Math.sin(t * 0.7 + index) * 2) * look.uwDrift * mote.speed * dt;
      mote.y += (Math.sin(t * 0.5 + index * 1.3) * 2 + 1.2) * mote.speed * dt;
      if (mote.x > SCENE_W + 2) mote.x -= SCENE_W + 4;
      if (mote.x < -2) mote.x += SCENE_W + 4;
      if (mote.y > SEABED_Y + 6) mote.y = 6 + seeded(index, Math.floor(t)) * 20;
    }
  }

  /** Draws one frame. */
  public draw(): void {
    const ctx = this._ctx;
    if (!ctx) return;
    const now = this._clock();
    const t = now / 1000;
    const look = this._look;
    const high = this._quality === 'high';
    const layers = this._layersOf();
    const cam = Math.sin(t * 0.13) * 4 + Math.sin(t * 0.37) * look.uwCurrent * 1.2;
    const at = (factor: number) => Math.round((-MARGIN - cam * factor) * DENSITY);
    this._water(ctx, look);
    this._surface(ctx, t, look);
    if (high) {
      ctx.globalAlpha = 0.3 + look.uwMurk * 0.4;
      ctx.drawImage(layers.far, at(PARALLAX.far), 0);
      ctx.globalAlpha = 1;
      this._school(ctx, t, look, cam);
    }
    this._rays(ctx, t, look);
    ctx.drawImage(layers.mid, at(PARALLAX.mid), 0);
    if (high) this._caustics(ctx, t, look, cam);
    for (const weed of SEAWEED) if (high || !weed.rich) this._weed(ctx, weed, t, look, cam * PARALLAX.mid);
    ctx.drawImage(layers.near, at(PARALLAX.near), 0);
    for (const weed of NEAR_WEED) this._weed(ctx, weed, t, look, cam * PARALLAX.near);
    // Less light in rain and storms; the animals stay lit enough to see.
    if (look.uwLight < 0.995) {
      ctx.fillStyle = css([4, 14, 26], (1 - look.uwLight) * 0.55);
      ctx.fillRect(0, 0, SCENE_W * DENSITY, SCENE_H * DENSITY);
    }
    ctx.save();
    ctx.scale(DENSITY, DENSITY);
    ctx.translate(-Math.round(cam * PARALLAX.mid), 0);
    this._equipment(ctx);
    this._animals(ctx, now);
    ctx.restore();
    ctx.save();
    ctx.scale(DENSITY, DENSITY);
    for (const bubble of this._bubbles) {
      disc(ctx, 'rgba(220, 245, 255, 0.75)', bubble.x, bubble.y, bubble.r, bubble.r);
      px(ctx, '#ffffff', bubble.x - bubble.r / 2, bubble.y - bubble.r / 2, 1, 1);
    }
    ctx.restore();
    if (look.uwMurk > 0.005) {
      ctx.fillStyle = css([46, 70, 64], look.uwMurk * 0.55);
      ctx.fillRect(0, 0, SCENE_W * DENSITY, SCENE_H * DENSITY);
    }
    this._snow(ctx, look);
    const dirt = this._view ? 100 - this._view.water.cleanliness : 0;
    if (dirt > 0) {
      ctx.fillStyle = `rgba(86, 104, 40, ${Math.min(0.55, dirt / 160)})`;
      ctx.fillRect(0, 0, SCENE_W * DENSITY, SCENE_H * DENSITY);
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
    // Half the drawn width: a fish swims fully out of sight before it comes back, a crab turns before it leaves.
    const half = this._halfWidth();
    if (motion === 'swim') {
      if (critter.x > SCENE_W + half) critter.x = -half;
      if (critter.x < -half) critter.x = SCENE_W + half;
    } else if (critter.x < half || critter.x > SCENE_W - half) {
      critter.x = Math.max(half, Math.min(SCENE_W - half, critter.x));
      if (motion !== 'school') critter.flip = !critter.flip;
      critter.vx = -critter.vx;
    }
    critter.y = Math.max(16, Math.min(SCENE_H - 8, critter.y));
    if (Math.abs(critter.vx) > 1) critter.flip = critter.vx < 0;
  }

  private _halfWidth(): number {
    const view = this._view;
    if (!view?.species) return 14;
    return Math.max(14, Math.round((spriteSize(view.species).w * drawnScale(view, view.species)) / 2));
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

  private _fillMotes(): void {
    const count = PARTICLES[this._quality];
    this._motes = Array.from({ length: count }, (_, i) => ({
      x: seeded(i, 51) * SCENE_W,
      y: 6 + seeded(i, 52) * (SEABED_Y - 6),
      speed: 0.6 + seeded(i, 53) * 0.8,
      size: seeded(i, 54) < 0.25 ? 2 : 1,
    }));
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
    const scale = drawnScale(view, view.species);
    // Painted at the size it is drawn, one sprite pixel per canvas pixel (the canvas has DENSITY pixels per art pixel).
    const clawless = view.model instanceof Crab ? view.model.clawless(view.batch) : 0;
    // Draw back to front: the ones lower in the water are nearer.
    const order = this._critters.map((critter, index) => ({ critter, index })).sort((a, b) => a.critter.y - b.critter.y);
    for (const { critter, index } of order) {
      const animation = this._animation(index, now);
      const phase = (Math.floor(now / FRAME_MS) + index) % 2 === 0 ? 0 : 1;
      const sprite = seafoodSprite(view.species, { animation, phase, clawless: index < clawless }, scale * DENSITY);
      const w = sprite.width / DENSITY;
      const h = sprite.height / DENSITY;
      ctx.save();
      ctx.translate(Math.round(critter.x), Math.round(critter.y));
      if (critter.flip) ctx.scale(-1, 1);
      ctx.drawImage(sprite, -Math.round(w / 2), -h, w, h);
      ctx.restore();
    }
  }

  /** Water in bands, lighter near the surface, in the colours of the weather. */
  private _water(ctx: CanvasRenderingContext2D, look: SeaLook): void {
    const bands = 12;
    const bottom = (SEABED_Y + 8) * DENSITY;
    for (let i = 0; i < bands; i++) {
      const top = Math.floor((i * bottom) / bands);
      const next = Math.floor(((i + 1) * bottom) / bands);
      ctx.fillStyle = css(mixRgb(look.uwTop, look.uwBottom, i / (bands - 1)));
      ctx.fillRect(0, top, SCENE_W * DENSITY, next - top);
    }
    ctx.fillStyle = css(look.uwBottom);
    ctx.fillRect(0, bottom, SCENE_W * DENSITY, SCENE_H * DENSITY - bottom);
  }

  /** The underside of the surface: a bright, rippling line, pocked by raindrops when it rains. */
  private _surface(ctx: CanvasRenderingContext2D, t: number, look: SeaLook): void {
    const width = SCENE_W * DENSITY;
    ctx.fillStyle = css(mixRgb(look.uwTop, [235, 250, 255], 0.45), 0.55 * look.uwLight + 0.15);
    ctx.beginPath();
    for (let x = 0; x < width; x += 2) {
      const y = Math.round(2 * DENSITY + Math.sin(x * 0.045 + t * 1.6 * look.waves) * 1.5 * DENSITY + Math.sin(x * 0.11 - t * 2.1) * 0.6 * DENSITY);
      ctx.rect(x, 0, 2, Math.max(1, y));
    }
    ctx.fill();
    if (look.ripples > 0.5) {
      const count = Math.round(look.ripples / 4);
      const tick = Math.floor(t * 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.beginPath();
      for (let i = 0; i < count; i++) ctx.rect(Math.round(seeded(i, tick) * width), Math.round(2 + seeded(i, tick + 99) * 4 * DENSITY), DENSITY + 1, 1);
      ctx.fill();
    }
  }

  private _rays(ctx: CanvasRenderingContext2D, t: number, look: SeaLook): void {
    const strength = look.uwLight * (1 - look.uwMurk);
    if (strength < 0.02) return;
    const d = DENSITY;
    for (let ray = 0; ray < 5; ray++) {
      const sway = Math.sin(t * 0.4 + ray * 1.7) * 14;
      const x = 20 + ray * 66 + sway;
      ctx.fillStyle = `rgba(255, 255, 230, ${((0.08 + 0.05 * Math.sin(t * 0.9 + ray)) * strength).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x * d, 0);
      ctx.lineTo((x + 18 + (ray % 2) * 8) * d, 0);
      ctx.lineTo((x + 52 + sway) * d, SEABED_Y * d);
      ctx.lineTo((x + 10 + sway) * d, SEABED_Y * d);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** A school of small fish far off, crossing the view; quicker in rough weather. */
  private _school(ctx: CanvasRenderingContext2D, t: number, look: SeaLook, cam: number): void {
    const color = css(mixRgb(look.uwBottom, [10, 26, 40], 0.4), 0.7);
    const fin = css(mixRgb(look.uwTop, [230, 240, 245], 0.3), 0.6);
    const pace = 1 + (look.uwDrift - 1) * 0.5;
    const span = SCENE_W + 60;
    const lead = (t * 9 * pace) % span;
    ctx.save();
    ctx.scale(DENSITY, DENSITY);
    for (let i = 0; i < SCHOOL; i++) {
      const x = ((lead + seeded(i, 61) * 34) % span) - 30 - cam * PARALLAX.fish;
      const y = 52 + seeded(i, 62) * 22 + Math.sin(t * 1.4 + i) * 2;
      px(ctx, color, x, y, 3, 1);
      px(ctx, color, x - 1, y - 0.5, 1, 2);
      px(ctx, fin, x + 2, y, 1, 0.5);
    }
    ctx.restore();
  }

  /** Light dancing on the sand: bright where three ripples of the surface meet. */
  private _caustics(ctx: CanvasRenderingContext2D, t: number, look: SeaLook, cam: number): void {
    const strength = look.uwLight * (1 - look.uwMurk * 1.5);
    if (strength < 0.05) return;
    const shift = cam * PARALLAX.mid;
    const paths: [number, string][] = [
      [1.7, `rgba(255, 255, 225, ${(0.1 * strength).toFixed(3)})`],
      [2.25, `rgba(255, 255, 235, ${(0.18 * strength).toFixed(3)})`],
    ];
    for (const [threshold, color] of paths) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let y = SEABED_Y - 3; y < SCENE_H; y++) {
        for (let x = 0; x < SCENE_W; x += 2) {
          const wx = x + shift;
          if (y < sandTop(wx) - 1) continue;
          const v = Math.sin(wx * 0.21 + t * 1.1) + Math.sin(y * 0.55 - t * 0.8 + wx * 0.07) + Math.sin((wx - y) * 0.13 + t * 0.6);
          if (v > threshold) ctx.rect(x * DENSITY, y * DENSITY, 2 * DENSITY, DENSITY);
        }
      }
      ctx.fill();
    }
  }

  private _weed(ctx: CanvasRenderingContext2D, weed: Seaweed, t: number, look: SeaLook, shift: number): void {
    const base = (weed.near ? SCENE_H + 2 : sandTop(weed.x) + 2) * DENSITY;
    const freq = 0.8 * (1 + (look.uwCurrent - 1) * 0.35);
    const lean = (look.uwCurrent - 1) * 2.2;
    const sway = (f: number) =>
      (Math.sin(t * freq + weed.phase * 6.28 + f * 1.8) * 3 * Math.pow(f, 1.4) * look.uwSway + lean * Math.pow(f, 1.2)) * DENSITY * (weed.height > 40 ? 1.2 : 1);
    paintSeaweed(new Pen(ctx), weed, Math.round((weed.x - shift) * DENSITY), Math.round(base), DENSITY, sway);
  }

  /** Marine snow: specks drifting with the current, streaking past in a storm. */
  private _snow(ctx: CanvasRenderingContext2D, look: SeaLook): void {
    const streak = Math.max(1, Math.round(look.uwDrift * look.uwCurrent * 0.5));
    ctx.fillStyle = 'rgba(222, 236, 230, 0.5)';
    ctx.beginPath();
    for (const mote of this._motes) ctx.rect(Math.round(mote.x * DENSITY), Math.round(mote.y * DENSITY), mote.size * streak, mote.size);
    ctx.fill();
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

  // ------------------------------------------------------------ cached layers

  private _layersOf(): Layers {
    if (this._layers) return this._layers;
    const width = (SCENE_W + 2 * MARGIN) * DENSITY;
    const height = SCENE_H * DENSITY;
    const make = (paint: (pen: Pen) => void) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        paint(new Pen(ctx));
      }
      return canvas;
    };
    this._layers = { far: make((pen) => this._paintFar(pen)), mid: make((pen) => this._paintMid(pen)), near: make((pen) => this._paintNear(pen)) };
    return this._layers;
  }

  /** Art x of the scene to canvas x of a cached layer. */
  private _lx(x: number): number {
    return (x + MARGIN) * DENSITY;
  }

  /** A reef far off: soft hills and the shapes of kelp, in one colour (drawn faint). */
  private _paintFar(pen: Pen): void {
    const d = DENSITY;
    const color = '#0d3a52';
    for (const [x, rx, ry] of [
      [-6, 40, 26],
      [52, 30, 16],
      [110, 46, 22],
      [176, 26, 12],
      [228, 50, 28],
      [300, 36, 18],
      [344, 30, 22],
    ]) {
      pen.disc(color, this._lx(x), (SEABED_Y + 2) * d, rx * d, ry * d);
    }
    // An arch of rock and far kelp.
    pen.disc(color, this._lx(150), (SEABED_Y - 18) * d, 9 * d, 14 * d);
    for (const [x, h] of [
      [36, 46],
      [90, 34],
      [204, 52],
      [262, 40],
    ]) {
      for (let i = 0; i < h * d; i++) pen.px(color, this._lx(x) + Math.round(Math.sin(i / (6 * d)) * 2 * d), (SEABED_Y - 8) * d - i, 2 * d, 1);
    }
  }

  /** The seabed, rocks and coral, painted once. */
  private _paintMid(pen: Pen): void {
    const d = DENSITY;
    const width = (SCENE_W + 2 * MARGIN) * d;
    paintSeabed(pen, width, SCENE_H * d, (x) => sandTop(x / d - MARGIN) * d, 7, d);
    const base = (x: number) => Math.round((sandTop(x) + 3) * d);
    // Coral behind the rocks.
    paintFanCoral(pen, this._lx(236), base(236) - 2 * d, 32 * d, '#b04aa8', 3);
    paintBranchCoral(pen, this._lx(100), base(100), 30 * d, '#e8694f', '#ffb08a', 5);
    paintBranchCoral(pen, this._lx(252), base(252), 22 * d, '#f39ac0', '#ffd6e6', 9);
    paintTubeCoral(pen, this._lx(62), base(62), '#f2b33c', '#ffe08a', 4);
    paintTubeCoral(pen, this._lx(196), base(196), '#8a5ac8', '#c4a4f0', 8, 4);
    paintFanCoral(pen, this._lx(-2), base(-2) - d, 24 * d, '#d8404a', 11);
    // Rocks of every size.
    paintRock(pen, this._lx(26), base(26), 19 * d, 11 * d, 1, 0);
    paintRock(pen, this._lx(150), base(150), 12 * d, 7 * d, 2, 1);
    paintRock(pen, this._lx(92), base(92) + d, 6 * d, 4 * d, 3, 2);
    paintRock(pen, this._lx(214), base(214) + d, 7 * d, 4 * d, 4, 0);
    paintRock(pen, this._lx(298), base(298), 20 * d, 12 * d, 5, 2);
    paintRock(pen, this._lx(276), base(276) + d, 8 * d, 5 * d, 6, 1);
    paintRock(pen, this._lx(336), base(336), 14 * d, 9 * d, 7, 0);
    // Coral in front of the rocks.
    paintBrainCoral(pen, this._lx(178), base(178) + d, 10 * d, '#b8c45a', '#7f8c34');
    paintBrainCoral(pen, this._lx(118), base(118) + 2 * d, 6 * d, '#e0a050', '#a86a2e');
    paintTubeCoral(pen, this._lx(312), base(312) - 2 * d, '#e86a6a', '#ffb0a0', 13, 3);
  }

  /** The foreground: dark rocks at the bottom corners, nearest the eye, under the animals. */
  private _paintNear(pen: Pen): void {
    const d = DENSITY;
    const shadow = '#0b2530';
    const edge = '#16404a';
    for (const [x, base, rx, ry] of [
      [-4, SCENE_H + 6, 30, 16],
      [22, SCENE_H + 4, 12, 8],
      [330, SCENE_H + 5, 32, 15],
    ]) {
      pen.disc(edge, this._lx(x), base * d, rx * d + d, ry * d + d);
      pen.disc(shadow, this._lx(x) + d, base * d + d, rx * d, ry * d);
    }
  }
}

function px(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(0.5, Math.round(w * 2) / 2), Math.max(0.5, Math.round(h * 2) / 2));
}

function disc(ctx: CanvasRenderingContext2D, color: string, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = -ry; y <= ry; y++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
    px(ctx, color, cx - half, cy + y, half * 2 + 1, 1);
  }
}
