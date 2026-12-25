import { boltRuns, BoltRun, flashLevel } from '@render/util/weather.func';
import { SeaFxQuality } from '../weather/sea-fx-quality';
import { css, mixRgb, Rgb, SeaLook, SeaWeatherMix } from '../weather/sea-weather-look';
import { LOW_LAYERS, WAVE_LAYERS, WaveField, WaveGrid } from '../weather/sea-waves';

/** Css px per art pixel: the surface is drawn small and scaled up, pixelated, like the Underwater View. */
export const SURFACE_PX: Readonly<Record<SeaFxQuality, number>> = { high: 3, low: 4 };

/** Most particles of each kind, per quality. */
const LIMITS: Readonly<Record<SeaFxQuality, { drops: number; ripples: number; spray: number; clouds: number; share: number }>> = {
  high: { drops: 900, ripples: 70, spray: 140, clouds: 7, share: 1 },
  low: { drops: 320, ripples: 24, spray: 0, clouds: 4, share: 0.45 },
};

const FOAM: Rgb = [236, 246, 250];
const CREST_LIGHT: Rgb = [214, 240, 252];
const SHALLOW: Rgb = [92, 196, 204];
const NAVY: Rgb = [10, 50, 94];
const CYAN: Rgb = [40, 174, 218];
const AQUA: Rgb = [112, 218, 238];
const SAND: Rgb = [222, 196, 138];
const WET_SAND: Rgb = [176, 148, 100];
/** Share of its near size a wave keeps at the horizon: the waves shrink and crowd together towards it. */
const FAR_SCALE = 0.3;
/** Css px a wave rises above the sea right in front on a clear day, times the wave scale of the weather. */
const WAVE_HEIGHT_CSS = 40;
/** Css px of the sea over which a slope of one wave height counts as steep: about a main wavelength over 2 pi. */
const SLOPE_CSS = 34;
const FLASH_MS = 650;
const MIN_STRIKE_GAP_MS = 1200;

/** A cage or open tile on the water, in css px of the scene: its centre at rest and its size. */
export interface CageShape {
  x: number;
  y: number;
  w: number;
  h: number;
  /** A built tile (a cage on floats); open water casts no shadow and makes no foam. */
  cage: boolean;
}

/** Size of the scene and where the sky ends, in css px. */
export interface SurfaceLayout {
  width: number;
  height: number;
  horizon: number;
}

interface Cloud {
  x: number;
  y: number;
  speed: number;
  light: HTMLCanvasElement;
  dark: HTMLCanvasElement;
}

interface Drop {
  x: number;
  y: number;
  len: number;
}

interface Ripple {
  x: number;
  y: number;
  age: number;
  life: number;
}

interface Spray {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
}

interface Strike {
  age: number;
  power: number;
  runs: BoltRun[];
  x: number;
}

/** A small seeded random, so the scene looks the same on every run (it is never game logic). */
export function surfaceRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** A stable 0..1 number for a pixel and a step of time: dithering of foam and glints. */
function grain(x: number, y: number, k: number): number {
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(k, 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Narrow crests over wide troughs, like real swells: -1..1 stays -1..1. */
function sharpen(h: number): number {
  const u = (h + 1) * 0.5;
  return 2 * u * Math.sqrt(Math.max(0, u)) - 1;
}

/** One colour of the water, darkened by `dim`, packed for an `ImageData` buffer. */
function pack(r: number, g: number, b: number, dim: number): number {
  return (255 << 24) | (Math.round(b * dim) << 16) | (Math.round(g * dim) << 8) | Math.round(r * dim);
}

function pixelDisc(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = -ry; y <= ry; y++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
    ctx.rect(Math.round(cx - half), Math.round(cy + y), half * 2 + 1, 1);
  }
}

/**
 * The open sea of the Sea bay on two canvases: behind the tiles the sky, clouds, sun, the far islands and shores, and
 * the water, drawn pixel by pixel from the sum of several wave trains (`WaveField`): each column is raised by the waves
 * and drawn from the front back, so a near crest stands up and hides the water behind it, its face banded in light and
 * dark water and its top white with foam; the waves shrink towards the horizon. Then the sun glints, then the soft shadow and the foam of each cage, raindrop rings and spray; in front of the
 * tiles the rain and the lightning. Everything follows the weather mix (`SeaWeatherMix`), so a change of weather
 * cross-fades. Pure canvas: the page runs it outside the Angular zone.
 */
export class SeaSurfaceScene {
  public readonly field = new WaveField();
  private readonly _grid = new WaveGrid();
  private readonly _back: CanvasRenderingContext2D | null;
  private readonly _front: CanvasRenderingContext2D | null;
  private readonly _rand = surfaceRandom(20_161);
  private _quality: SeaFxQuality = 'high';
  private _layout: SurfaceLayout = { width: 1, height: 1, horizon: 0 };
  private _w = 1;
  private _h = 1;
  private _horizon = 0;
  private _image: ImageData | null = null;
  private _pixels: Uint32Array | null = null;
  private _row = new Float32Array(1);
  private _nearRow = new Float32Array(1);
  /** Per column: the highest pixel drawn so far this frame, and the row of the sea that drew it. */
  private _top = new Int32Array(1);
  private _topRow = new Int32Array(1);
  /** Per pixel of the water: 1 the rim of a crest standing in front of farther water, 2 the shade just behind it, 3 foam. */
  private _marks = new Uint8Array(1);
  private _cages: CageShape[] = [];
  private _clouds: Cloud[] = [];
  private _drops: Drop[] = [];
  private _ripples: Ripple[] = [];
  private _spray: Spray[] = [];
  private _strike: Strike | null = null;
  private _sinceStrike = 0;
  private _rippleDebt = 0;
  private _sprayDebt = 0;
  private _time = 0;
  private _frontDirty = true;
  private _look: SeaLook;

  constructor(
    private readonly _backCanvas: HTMLCanvasElement,
    private readonly _frontCanvas: HTMLCanvasElement,
    private _mix: SeaWeatherMix,
    private readonly _clock: () => number = () => performance.now(),
  ) {
    this._back = _backCanvas.getContext('2d');
    this._front = _frontCanvas.getContext('2d');
    this._look = _mix.look(_clock());
    this.resize(this._layout);
  }

  public get quality(): SeaFxQuality {
    return this._quality;
  }

  /** Art pixels across and down, and the row the sky ends on. */
  public get size(): { width: number; height: number; horizon: number } {
    return { width: this._w, height: this._h, horizon: this._horizon };
  }

  public get look(): SeaLook {
    return this._look;
  }

  public get dropCount(): number {
    return this._drops.length;
  }

  public get striking(): boolean {
    return this._strike !== null;
  }

  public setMix(mix: SeaWeatherMix): void {
    this._mix = mix;
  }

  public setQuality(quality: SeaFxQuality): void {
    if (quality === this._quality) return;
    this._quality = quality;
    this.field.useLayers(quality === 'low' ? LOW_LAYERS : WAVE_LAYERS.length);
    this.resize(this._layout);
  }

  public resize(layout: SurfaceLayout): void {
    this._layout = { width: Math.max(1, layout.width), height: Math.max(1, layout.height), horizon: Math.max(0, Math.min(layout.height, layout.horizon)) };
    const px = SURFACE_PX[this._quality];
    this._w = Math.max(1, Math.ceil(this._layout.width / px));
    this._h = Math.max(1, Math.ceil(this._layout.height / px));
    this._horizon = Math.round(this._layout.horizon / px);
    for (const canvas of [this._backCanvas, this._frontCanvas]) {
      canvas.width = this._w;
      canvas.height = this._h;
    }
    if (this._back) this._back.imageSmoothingEnabled = false;
    if (this._front) this._front.imageSmoothingEnabled = false;
    const rows = Math.max(1, this._h - this._horizon);
    this._image = this._back ? this._back.createImageData(this._w, rows) : null;
    this._pixels = this._image ? new Uint32Array(this._image.data.buffer) : null;
    this._row = new Float32Array(this._w);
    this._nearRow = new Float32Array(this._w);
    this._top = new Int32Array(this._w);
    this._topRow = new Int32Array(this._w);
    this._marks = new Uint8Array(this._w * rows);
    this._grid.resize(this._w, px, this.field.layers.length);
    this._clouds = this._makeClouds();
    this._drops = [];
    this._ripples = [];
    this._spray = [];
    this._frontDirty = true;
  }

  /**
   * Where css row `yCss` of the scene lies on the sea the waves run over: rows near the horizon cover more of it, so
   * the waves look smaller and closer together there. The bottom edge maps onto itself. Pass it to `field.bob` so the
   * cages ride the waves that are drawn under them.
   */
  public waveY(yCss: number): number {
    const top = this._layout.horizon;
    const span = Math.max(1, this._layout.height - top);
    const scale = FAR_SCALE + (1 - FAR_SCALE) * Math.min(1.5, Math.max(0, (yCss - top) / span));
    return top + span - (span / (1 - FAR_SCALE)) * Math.log(1 / scale);
  }

  /** The cages and open tiles on the water, in css px at rest. */
  public setCages(cages: readonly CageShape[]): void {
    this._cages = [...cages];
  }

  /** Runs the scene `dtSec` seconds on: waves, clouds, rain, rings, spray and lightning. */
  public step(dtSec: number): void {
    const dt = Math.max(0, Math.min(0.1, dtSec));
    const look = (this._look = this._mix.look(this._clock()));
    this._time += dt;
    this.field.advance(dt, look.waves, look.chop);
    const px = SURFACE_PX[this._quality];
    for (const cloud of this._clouds) {
      cloud.x += (cloud.speed * (1 + look.clouds) * dt) / px;
      if (cloud.x > this._w + 4) cloud.x = -cloud.light.width - 4;
    }
    this._stepRain(look, dt, px);
    this._stepRipples(look, dt);
    this._stepSpray(look, dt, px);
    this._stepLightning(look, dt);
  }

  /** Draws one frame on both canvases. */
  public draw(): void {
    const look = this._look;
    const back = this._back;
    if (back) {
      this._sky(back, look);
      this._water(back, look);
      this._shores(back, look);
      this._cagesFx(back, look);
      this._ripplesFx(back);
      this._sprayFx(back);
    }
    if (this._front) this._frontFx(this._front, look);
  }

  // ------------------------------------------------------------ motion

  private _stepRain(look: SeaLook, dt: number, px: number): void {
    const limits = LIMITS[this._quality];
    const area = this._layout.width * this._layout.height;
    const wanted = Math.min(limits.drops, Math.round((look.rain * area * limits.share) / 10_000));
    while (this._drops.length > wanted) this._drops.pop();
    while (this._drops.length < wanted) this._drops.push({ x: this._rand() * this._w, y: this._rand() * this._h, len: (7 + this._rand() * 7) / px });
    const fall = (look.rainSpeed * dt) / px;
    for (const drop of this._drops) {
      drop.y += fall;
      drop.x += fall * look.rainSlant;
      if (drop.y - drop.len > this._h) {
        drop.y = -this._rand() * 20;
        drop.x = this._rand() * (this._w + this._h * look.rainSlant) - this._h * look.rainSlant;
      }
      if (drop.x > this._w + 4) drop.x -= this._w + 8;
    }
  }

  private _stepRipples(look: SeaLook, dt: number): void {
    const limits = LIMITS[this._quality];
    const waterArea = this._layout.width * Math.max(0, this._layout.height - this._layout.horizon);
    this._rippleDebt += (look.ripples * limits.share * waterArea * dt) / 100_000;
    for (const ripple of this._ripples) ripple.age += dt;
    this._ripples = this._ripples.filter((ripple) => ripple.age < ripple.life);
    while (this._rippleDebt >= 1) {
      this._rippleDebt -= 1;
      if (this._ripples.length >= limits.ripples) continue;
      const rows = this._h - this._horizon;
      this._ripples.push({ x: this._rand() * this._w, y: this._horizon + 2 + this._rand() * (rows - 2), age: 0, life: 0.5 + this._rand() * 0.35 });
    }
  }

  private _stepSpray(look: SeaLook, dt: number, px: number): void {
    const limits = LIMITS[this._quality];
    const waterArea = this._layout.width * Math.max(0, this._layout.height - this._layout.horizon);
    this._sprayDebt += (look.spray * limits.share * waterArea * dt) / 100_000;
    const gravity = 260 / px;
    for (const spray of this._spray) {
      spray.age += dt;
      spray.vy += gravity * dt;
      spray.x += spray.vx * dt;
      spray.y += spray.vy * dt;
    }
    this._spray = this._spray.filter((spray) => spray.age < spray.life);
    while (this._sprayDebt >= 1) {
      this._sprayDebt -= 1;
      if (this._spray.length >= limits.spray) continue;
      const rows = this._h - this._horizon;
      const y = this._horizon + rows * (0.15 + this._rand() * 0.85);
      this._spray.push({ x: this._rand() * this._w, y, vx: (40 + this._rand() * 80) / px, vy: -(60 + this._rand() * 90) / px, age: 0, life: 0.5 + this._rand() * 0.4 });
    }
  }

  private _stepLightning(look: SeaLook, dt: number): void {
    const ms = dt * 1000;
    this._sinceStrike += ms;
    if (this._strike) {
      this._strike.age += ms;
      if (this._strike.age >= FLASH_MS) this._strike = null;
    }
    const chance = (look.strikes / 60_000) * ms;
    if (this._sinceStrike < MIN_STRIKE_GAP_MS || this._rand() >= chance) return;
    this._sinceStrike = 0;
    const power = look.strikePower * (0.4 + 0.6 * this._rand());
    // A faint, far strike (light rain) only lights the clouds; a near one shows its bolt down to the sea.
    const rows = power > 0.5 ? Math.round((this._horizon + (this._h - this._horizon) * 0.25 * power) / 2) : 0;
    this._strike = { age: 0, power, runs: rows > 0 ? boltRuns(rows, this._rand) : [], x: Math.round(this._w * (0.1 + this._rand() * 0.8)) };
  }

  // ------------------------------------------------------------ drawing: behind the tiles

  private _sky(ctx: CanvasRenderingContext2D, look: SeaLook): void {
    const horizon = this._horizon;
    if (horizon <= 0) return;
    const bands = 12;
    for (let i = 0; i < bands; i++) {
      const top = Math.floor((i * horizon) / bands);
      const bottom = Math.floor(((i + 1) * horizon) / bands);
      ctx.fillStyle = css(mixRgb(look.skyTop, look.skyBottom, i / (bands - 1)));
      ctx.fillRect(0, top, this._w, bottom - top);
    }
    const px = SURFACE_PX[this._quality];
    // The sun and its glow, only in clear weather.
    if (look.sun > 0.01) {
      const sx = Math.round(this._w * 0.82);
      const sy = Math.round(horizon * 0.5);
      const r = Math.round(26 / px);
      ctx.globalAlpha = look.sun * 0.25;
      ctx.fillStyle = 'rgb(255, 236, 150)';
      ctx.beginPath();
      pixelDisc(ctx, sx, sy, r + Math.round(10 / px), r + Math.round(10 / px));
      ctx.fill();
      ctx.globalAlpha = look.sun;
      ctx.fillStyle = 'rgb(255, 224, 110)';
      ctx.beginPath();
      pixelDisc(ctx, sx, sy, r, r);
      ctx.fill();
      ctx.fillStyle = 'rgb(255, 246, 196)';
      ctx.beginPath();
      pixelDisc(ctx, sx - Math.round(r / 3), sy - Math.round(r / 3), Math.round(r / 3), Math.round(r / 3));
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    const shown = Math.min(this._clouds.length, Math.round(2 + look.clouds * (this._clouds.length - 2)));
    for (let i = 0; i < shown; i++) {
      const cloud = this._clouds[i];
      const y = Math.round(cloud.y * horizon);
      ctx.globalAlpha = Math.min(1, 0.55 + look.clouds * 0.45);
      ctx.drawImage(cloud.light, Math.round(cloud.x), y);
      if (look.cloudDark > 0.01) {
        ctx.globalAlpha = look.cloudDark;
        ctx.drawImage(cloud.dark, Math.round(cloud.x), y);
      }
    }
    ctx.globalAlpha = 1;
    // Low scud of a storm along the horizon.
    if (look.cloudDark > 0.01) {
      ctx.fillStyle = css([58, 64, 80], look.cloudDark * 0.45);
      ctx.fillRect(0, Math.round(horizon * 0.72), this._w, horizon - Math.round(horizon * 0.72));
    }
    // Far islands across the bay, hazy.
    const island = mixRgb(look.skyBottom, [64, 104, 92], 0.5);
    ctx.fillStyle = css(island);
    ctx.beginPath();
    for (const [at, width, height] of [
      [0.16, 0.14, 9],
      [0.3, 0.07, 5],
      [0.62, 0.1, 6],
    ]) {
      const cx = Math.round(this._w * at);
      const rx = Math.round((this._w * width) / 2);
      const ry = Math.max(1, Math.round(height / px));
      for (let y = 0; y < ry; y++) {
        const half = Math.round(rx * Math.sqrt(1 - (y / ry) ** 2));
        ctx.rect(cx - half, horizon - 1 - y, half * 2, 1);
      }
    }
    ctx.fill();
    if (look.dark > 0.005) {
      ctx.fillStyle = css([8, 12, 24], look.dark);
      ctx.fillRect(0, 0, this._w, horizon);
    }
  }

  private _water(ctx: CanvasRenderingContext2D, look: SeaLook): void {
    const image = this._image;
    const pixels = this._pixels;
    if (!image || !pixels) return;
    const px = SURFACE_PX[this._quality];
    const rows = image.height;
    const width = this._w;
    const top = this._top;
    const topRow = this._topRow;
    const marks = this._marks;
    top.fill(rows);
    topRow.fill(0);
    marks.fill(0);
    let cur = this._row;
    let near = this._nearRow;
    const shine = Math.floor(this._time * 5);
    const foamStep = Math.floor(this._time * 4);
    const sunX = this._w * 0.82;
    const shore = this._shoreDepth();
    const dim = 1 - look.dark;
    // Bright turquoise faces on a clear day, greyer ones under a storm sky.
    const tint = Math.max(0.2, 0.72 - look.dark * 1.6);
    // Height (-1..1 after sharpening) from which a crest is white; rougher weather breaks lower down.
    const cap = 0.32 + 0.15 * Math.min(1.2, look.whitecap);
    const height = (WAVE_HEIGHT_CSS * look.waves * (1 + 0.25 * look.chop)) / px;
    const last = Math.max(1, rows - 1);
    const foamDepth = Math.max(2, Math.round(9 / px));
    // Rows of sea below the bottom edge, whose crests rise into view.
    const below = Math.ceil(height * 1.6) + 2;
    let nearWorld = Number.NaN;
    for (let r = rows - 1 + below; r >= 0; r--) {
      const depth = r / last;
      const shown = Math.min(1, depth);
      const lift = height * (FAR_SCALE + (1 - FAR_SCALE) * Math.min(1.5, depth));
      const world = this.waveY((this._horizon + r + 0.5) * px);
      this._grid.row(this.field, world, 1, cur);
      for (let x = 0; x < width; x++) cur[x] = sharpen(cur[x]);
      const slopeK = Number.isNaN(nearWorld) ? 0 : SLOPE_CSS / Math.max(0.5, nearWorld - world);
      const body = mixRgb(look.waterFar, look.waterNear, Math.pow(shown, 0.8));
      const deep = mixRgb(body, NAVY, 0.55);
      const face = mixRgb(body, CYAN, tint);
      const mid = mixRgb(body, CYAN, tint * 0.45);
      const bright = mixRgb(body, AQUA, tint);
      const lip = mixRgb(bright, CREST_LIGHT, 0.6);
      const edge = r < rows ? this._shoreEdge(r, shore) : -1;
      const reflect = (3 + 30 * shown) / px;
      const troughShade = 0.5 + look.trough;
      for (let x = 0; x < width; x++) {
        const h = cur[x];
        const y0 = Math.round(r - (h + 0.25) * lift);
        const y1 = Math.min(top[x], rows);
        if (y0 >= y1) continue;
        // This row shows above water drawn by a much nearer one: that near crest hides the sea between them.
        if (y1 < rows && topRow[x] - r >= 3) {
          marks[y1 * width + x] = 1;
          marks[(y1 - 1) * width + x] = 2;
          if (y1 - 2 >= Math.max(0, y0)) marks[(y1 - 2) * width + x] = 2;
        }
        top[x] = y0;
        topRow[x] = r;
        // Rising away from the viewer: the face of a wave, turned towards us.
        const slope = (h - near[x]) * slopeK;
        let cr: number;
        let cg: number;
        let cb: number;
        let foam = h > cap || (h > cap - 0.08 && grain(x, r, foamStep) < (h - cap + 0.08) * 8);
        if (foam) {
          [cr, cg, cb] = FOAM;
        } else if (h > cap - 0.14 && slope > 0) {
          [cr, cg, cb] = lip;
        } else if (slope > 0.15) {
          // Bands of light and dark water down the face, following its height like the streaks of a rolling wave.
          const band = Math.floor((cap - h) / 0.2);
          [cr, cg, cb] = band === 0 ? bright : band % 2 === 1 ? face : mid;
          if (h < -0.3) [cr, cg, cb] = mixRgb([cr, cg, cb], deep, 0.5);
        } else if (h < 0) {
          [cr, cg, cb] = mixRgb(body, deep, Math.min(1, -h * 2.6 * troughShade));
        } else if (slope < -0.1) {
          // The back of a wave, turned away: dark, so the white crest in front of it stands out.
          [cr, cg, cb] = mixRgb(body, deep, Math.min(1, 0.5 - slope * 0.5));
        } else {
          [cr, cg, cb] = mixRgb(body, mid, h);
        }
        const toShore = edge < 0 ? 99 : Math.min(x - edge, width - 1 - edge - x);
        if (!foam && toShore < 14) {
          const s = (1 - Math.max(0, toShore) / 14) * 0.55 * (1 - shown * 0.6);
          cr += (SHALLOW[0] - cr) * s;
          cg += (SHALLOW[1] - cg) * s;
          cb += (SHALLOW[2] - cb) * s;
        }
        if (!foam && look.sun > 0.02) {
          // The sun's reflection runs down the water below it; glints sparkle on the crests, most of them in it.
          const glow = Math.max(0, 1 - Math.abs(x - sunX) / reflect);
          const warm = glow * look.sun * 0.3 * (h > 0 ? 1 : 0.35);
          cr += (255 - cr) * warm;
          cg += (232 - cg) * warm;
          cb += (176 - cb) * warm;
          foam = h > cap - 0.2 && grain(x, r, shine) < look.sun * (0.004 + glow * 0.16);
          if (foam) [cr, cg, cb] = FOAM;
        }
        const color = pack(cr, cg, cb, dim);
        // Foam lies on the very top of a crest; down the steep face under it the water shows through, light.
        const foamEnd = foam ? y0 + foamDepth : y1;
        const under = foam && foamEnd < y1 ? pack(lip[0], lip[1], lip[2], dim) : color;
        for (let y = Math.max(0, y0); y < y1; y++) {
          const white = y < foamEnd;
          pixels[y * width + x] = white ? color : under;
          if (foam && white) marks[y * width + x] = 3;
        }
      }
      [cur, near] = [near, cur];
      nearWorld = world;
    }
    // Far troughs can dip below the horizon: fill above them with the far sea.
    const far = pack(look.waterFar[0], look.waterFar[1], look.waterFar[2], dim);
    for (let x = 0; x < width; x++) for (let y = 0; y < Math.min(top[x], rows); y++) pixels[y * width + x] = far;
    this._crestEdges(pixels, marks, dim);
    ctx.putImageData(image, 0, this._horizon);
  }

  /**
   * Lights the rim of each crest that stands in front of farther water and shades the water just behind it, and draws a
   * dark line over the top of the foam, so each white crest stands clear of the sea behind it.
   */
  private _crestEdges(pixels: Uint32Array, marks: Uint8Array, dim: number): void {
    const [lr, lg, lb] = CREST_LIGHT.map((c) => c * dim);
    const width = this._w;
    for (let i = width; i < marks.length; i++) if (marks[i] === 3 && marks[i - width] !== 3) marks[i - width] = 2;
    for (let i = 0; i < marks.length; i++) {
      const mark = marks[i];
      if (mark === 0 || mark === 3) continue;
      const p = pixels[i];
      let r = p & 255;
      let g = (p >>> 8) & 255;
      let b = (p >>> 16) & 255;
      if (mark === 1) {
        r += (lr - r) * 0.5;
        g += (lg - g) * 0.5;
        b += (lb - b) * 0.5;
      } else {
        r *= 0.62;
        g *= 0.62;
        b *= 0.62;
      }
      pixels[i] = pack(r, g, b, 1);
    }
  }

  /** Rows of water the shores reach down. */
  private _shoreDepth(): number {
    return Math.round((this._h - this._horizon) * 0.42);
  }

  /** How far the shore on each side reaches into the water on row `r` of the water, in art pixels. */
  private _shoreEdge(r: number, depth: number): number {
    if (r >= depth) return -1;
    const reach = Math.min(this._w * 0.075, 70 / SURFACE_PX[this._quality]);
    return Math.round(reach * Math.pow(1 - r / depth, 1.6));
  }

  private _shores(ctx: CanvasRenderingContext2D, look: SeaLook): void {
    const depth = this._shoreDepth();
    const top = this._horizon;
    const dim = 1 - look.dark;
    const tint = (color: Rgb) => css([color[0] * dim, color[1] * dim, color[2] * dim]);
    const edges: number[] = [];
    for (let r = 0; r < depth; r++) edges.push(this._shoreEdge(r, depth));
    ctx.fillStyle = tint(SAND);
    ctx.beginPath();
    edges.forEach((edge, r) => {
      if (edge <= 0) return;
      ctx.rect(0, top + r, edge, 1);
      ctx.rect(this._w - edge, top + r, edge, 1);
    });
    ctx.fill();
    ctx.fillStyle = tint(WET_SAND);
    ctx.beginPath();
    edges.forEach((edge, r) => {
      if (edge <= 1) return;
      ctx.rect(edge - 2, top + r, 2, 1);
      ctx.rect(this._w - edge, top + r, 2, 1);
    });
    ctx.fill();
    // Rocks on the sand.
    ctx.fillStyle = tint([112, 108, 104]);
    ctx.beginPath();
    for (const [r, side] of [
      [0.1, 0],
      [0.25, 1],
      [0.05, 1],
    ]) {
      const row = Math.round(depth * r);
      const edge = edges[row] ?? 0;
      if (edge < 6) continue;
      const x = side === 0 ? Math.round(edge * 0.45) : this._w - Math.round(edge * 0.45);
      pixelDisc(ctx, x, top + row, 3, 2);
    }
    ctx.fill();
    // Foam lapping on the shore, more of it in rough weather.
    ctx.fillStyle = css(FOAM, 0.55 + look.foam * 0.4);
    ctx.beginPath();
    edges.forEach((edge, r) => {
      if (edge <= 0) return;
      const wash = Math.max(0, Math.round((0.5 + 0.5 * Math.sin(this._time * 1.7 * look.waves + r * 0.35)) * (1 + look.foam * 3)));
      ctx.rect(edge, top + r, wash + 1, 1);
      ctx.rect(this._w - edge - wash - 1, top + r, wash + 1, 1);
    });
    ctx.fill();
  }

  private _cagesFx(ctx: CanvasRenderingContext2D, look: SeaLook): void {
    if (this._cages.length === 0) return;
    const px = SURFACE_PX[this._quality];
    const diamond = (cx: number, cy: number, hw: number, hh: number) => {
      ctx.moveTo(cx, cy - hh);
      ctx.lineTo(cx + hw, cy);
      ctx.lineTo(cx, cy + hh);
      ctx.lineTo(cx - hw, cy);
      ctx.closePath();
    };
    // Soft shadows: the higher a cage rides on a wave, the further its shadow falls from it.
    ctx.fillStyle = css([6, 26, 44], 0.2 * (1 - look.dark * 0.5));
    ctx.beginPath();
    for (const cage of this._cages) {
      if (!cage.cage) continue;
      const lift = -this.field.bob(cage.x, this.waveY(cage.y)).y;
      const drop = 5 + Math.max(0, lift) * 0.8;
      diamond(cage.x / px, (cage.y + drop) / px, (cage.w * 0.5) / px, (cage.h * 0.5) / px);
    }
    ctx.fill();
    // Foam where the waves meet the floats: dots along the rim of each cage.
    const step = Math.floor(this._time * 4 * look.waves);
    ctx.fillStyle = css(FOAM, 0.85);
    ctx.beginPath();
    this._cages.forEach((cage, index) => {
      if (!cage.cage) return;
      const hw = (cage.w * 0.5) / px + 1;
      const hh = (cage.h * 0.5) / px + 1;
      const cx = cage.x / px;
      const cy = (cage.y - this.field.bob(cage.x, this.waveY(cage.y)).y * 0.3) / px;
      const dots = Math.round((hw + hh) * 2);
      for (let i = 0; i < dots; i++) {
        if (grain(i, index, step) >= 0.18 + look.foam * 0.55) continue;
        const t = i / dots;
        const side = Math.floor(t * 4);
        const f = t * 4 - side;
        const [ax, ay, bx, by] = [
          [0, -hh, hw, 0],
          [hw, 0, 0, hh],
          [0, hh, -hw, 0],
          [-hw, 0, 0, -hh],
        ][side];
        ctx.rect(Math.round(cx + ax + (bx - ax) * f), Math.round(cy + ay + (by - ay) * f), 1 + (i % 3 === 0 ? 1 : 0), 1);
      }
    });
    ctx.fill();
  }

  private _ripplesFx(ctx: CanvasRenderingContext2D): void {
    for (const ripple of this._ripples) {
      const t = ripple.age / ripple.life;
      const r = 1 + t * 4;
      ctx.fillStyle = css(FOAM, (1 - t) * 0.7);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.rect(Math.round(ripple.x + Math.cos(a) * r), Math.round(ripple.y + Math.sin(a) * r * 0.45), 1, 1);
      }
      ctx.fill();
    }
  }

  private _sprayFx(ctx: CanvasRenderingContext2D): void {
    if (this._spray.length === 0) return;
    ctx.fillStyle = css(FOAM, 0.8);
    ctx.beginPath();
    for (const spray of this._spray) ctx.rect(Math.round(spray.x), Math.round(spray.y), 1, 1);
    ctx.fill();
  }

  // ------------------------------------------------------------ drawing: in front of the tiles

  private _frontFx(ctx: CanvasRenderingContext2D, look: SeaLook): void {
    const strike = this._strike;
    const busy = this._drops.length > 0 || strike !== null || look.dark > 0.005;
    if (!busy && !this._frontDirty) return;
    ctx.clearRect(0, 0, this._w, this._h);
    this._frontDirty = busy;
    if (!busy) return;
    // A little of the storm's gloom over the tiles too, light enough to keep them easy to read.
    if (look.dark > 0.005) {
      ctx.fillStyle = css([10, 16, 30], look.dark * 0.35);
      ctx.fillRect(0, 0, this._w, this._h);
    }
    if (this._drops.length > 0) {
      ctx.strokeStyle = css([212, 228, 246], 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const drop of this._drops) {
        const x = Math.round(drop.x) + 0.5;
        ctx.moveTo(x, Math.round(drop.y));
        ctx.lineTo(Math.round(x - drop.len * look.rainSlant) + 0.5, Math.round(drop.y - drop.len));
      }
      ctx.stroke();
    }
    if (strike) {
      const level = flashLevel(strike.age / FLASH_MS);
      ctx.fillStyle = css([236, 242, 255], 0.42 * strike.power * level);
      ctx.fillRect(0, 0, this._w, this._h);
      if (strike.runs.length > 0 && level > 0) {
        const cell = 2;
        ctx.globalAlpha = Math.min(1, level * 1.5);
        ctx.fillStyle = 'rgba(159, 184, 255, 0.4)';
        ctx.beginPath();
        strike.runs.forEach(({ x, y, width }) => ctx.rect(strike.x + (x - 1) * cell, y * cell, (width + 2) * cell, cell));
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        strike.runs.forEach(({ x, y, width }) => ctx.rect(strike.x + x * cell, y * cell, width * cell, cell));
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  private _makeClouds(): Cloud[] {
    const px = SURFACE_PX[this._quality];
    const count = LIMITS[this._quality].clouds;
    const rand = surfaceRandom(911);
    const clouds: Cloud[] = [];
    for (let i = 0; i < count; i++) {
      const width = Math.round((60 + rand() * 70) / px);
      const height = Math.round((16 + rand() * 12) / px);
      const puffs = Array.from({ length: 3 + Math.floor(rand() * 3) }, () => ({ x: rand(), r: 0.35 + rand() * 0.45 }));
      const paint = (body: string, shade: string) => {
        const canvas = document.createElement('canvas');
        canvas.width = width + 2;
        canvas.height = height + 2;
        const ctx = canvas.getContext('2d');
        if (!ctx) return canvas;
        const shape = (color: string, dy: number) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          for (const puff of puffs) {
            const r = Math.max(2, Math.round(height * puff.r));
            pixelDisc(ctx, 1 + Math.round(r + puff.x * (width - 2 * r)), height + 1 - r + dy, r, r);
          }
          ctx.rect(1, height - Math.round(height * 0.25) + dy, width, Math.round(height * 0.25));
          ctx.fill();
        };
        shape(shade, 0);
        shape(body, -1);
        return canvas;
      };
      clouds.push({
        x: rand() * this._w,
        y: 0.1 + rand() * 0.55,
        speed: 4 + rand() * 6,
        light: paint('rgb(248, 250, 253)', 'rgb(206, 218, 232)'),
        dark: paint('rgb(96, 104, 120)', 'rgb(62, 68, 84)'),
      });
    }
    return clouds;
  }
}
