import { CameraState } from '@render/core/coords.func';
import { boltRuns, BoltRun, flashLevel } from '@render/assets/weather.func';
import { SeaShore } from '../camera/sea-world';
import { SeaFxQuality } from '../weather/sea-fx-quality';
import { css, mixRgb, Rgb, SeaLook, SeaWeatherMix } from '../weather/sea-weather-look';
import { LOW_LAYERS, WAVE_LAYERS, WaveField, WaveGrid } from '../weather/sea-waves';

/** Css px per art pixel: the surface is drawn small and scaled up, pixelated, like the Underwater View. */
export const SURFACE_PX: Readonly<Record<SeaFxQuality, number>> = { high: 3, low: 4 };

/** Most particles of each kind, per quality. */
const LIMITS: Readonly<Record<SeaFxQuality, { drops: number; ripples: number; spray: number; share: number }>> = {
  high: { drops: 900, ripples: 70, spray: 140, share: 1 },
  low: { drops: 320, ripples: 24, spray: 0, share: 0.45 },
};

const FOAM: Rgb = [236, 246, 250];
const CREST_LIGHT: Rgb = [214, 240, 252];
const SHALLOW: Rgb = [92, 196, 204];
const NAVY: Rgb = [10, 50, 94];
const CYAN: Rgb = [40, 174, 218];
const AQUA: Rgb = [112, 218, 238];
const SAND: Rgb = [226, 200, 142];
const SAND_LIGHT: Rgb = [240, 220, 168];
const SAND_DARK: Rgb = [196, 168, 112];
const WET_SAND: Rgb = [178, 148, 98];
const SHELL: Rgb = [246, 226, 218];
/** Css px (at zoom 1) a wave rises above the sea on a clear day, times the wave scale of the weather. */
const WAVE_HEIGHT_CSS = 40;
/** Css px of the sea over which a slope of one wave height counts as steep: about a main wavelength over 2 pi. */
const SLOPE_CSS = 34;
/** Tiles of sea off the beach over which the water shallows: the waves flatten and turn turquoise. */
const SHALLOW_TILES = 1.4;
/** Tiles of wet sand above the water line. */
const WET_TILES = 0.16;
const FLASH_MS = 650;
const MIN_STRIKE_GAP_MS = 1200;

/** A cage or open tile on the water, in css px of the world (zoom 1): its centre at rest and its size. */
export interface CageShape {
  x: number;
  y: number;
  w: number;
  h: number;
  /** A built tile (a cage on floats); open water casts no shadow and makes no foam. */
  cage: boolean;
}

/** Size of the scene, in css px. */
export interface SurfaceLayout {
  width: number;
  height: number;
}

/** The tile coordinates of a world point as two linear forms: `x = ax·wx + ay·wy + c`, `y = bx·wx + by·wy + d`. */
interface ShoreForm {
  ax: number;
  ay: number;
  c: number;
  bx: number;
  by: number;
  d: number;
  beach: number;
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

/** The column of tiles the beach reaches to at tile row `ty`: a gently wavy shore line. */
function shoreLine(beach: number, ty: number): number {
  return beach + 0.22 * Math.sin(ty * 1.1) + 0.1 * Math.sin(ty * 2.9 + 1.3);
}

/**
 * The Sea bay seen from above, on two canvases that fill the screen. Behind the tiles: the sea, drawn pixel by pixel
 * from the sum of several wave trains (`WaveField`), each column raised by the waves and drawn from the front back, so a
 * near crest stands up and hides the water behind it, its face banded in light and dark water and its top white with
 * foam; the beach along the upper-left side of the world, where the sea shallows, flattens and laps on wet sand; sun
 * glints, the soft shadow and the foam of each cage, raindrop rings and spray. In front of the tiles: the rain and the
 * lightning. The sea lies in world coordinates under a camera (`setCamera`), so it pans and zooms with the tiles. It all
 * follows the weather mix (`SeaWeatherMix`), so a change of weather cross-fades. Pure canvas: the page runs it outside
 * the Angular zone.
 */
export class SeaSurfaceScene {
  private readonly _field = new WaveField();
  private readonly _grid = new WaveGrid();
  private readonly _back: CanvasRenderingContext2D | null;
  private readonly _front: CanvasRenderingContext2D | null;
  private readonly _rand = surfaceRandom(20_161);
  private _quality: SeaFxQuality = 'high';
  private _layout: SurfaceLayout = { width: 1, height: 1 };
  private _w = 1;
  private _h = 1;
  private _camera: CameraState = { x: 0, y: 0, zoom: 1 };
  private _shore: ShoreForm | null = null;
  private _image: ImageData | null = null;
  private _pixels: Uint32Array | null = null;
  private _row = new Float32Array(1);
  private _nearRow = new Float32Array(1);
  /** Per column of the row being drawn: tiles from the shore line (negative on the beach). */
  private _land = new Float32Array(1);
  /** Per column: the highest pixel drawn so far this frame, and the row of the sea that drew it. */
  private _top = new Int32Array(1);
  private _topRow = new Int32Array(1);
  /** Per pixel of the water: 1 the rim of a crest standing in front of farther water, 2 the shade just behind it, 3 foam. */
  private _marks = new Uint8Array(1);
  private _cages: CageShape[] = [];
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

  /** Art pixels across and down. */
  public get size(): { width: number; height: number } {
    return { width: this._w, height: this._h };
  }

  public get camera(): Readonly<CameraState> {
    return this._camera;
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

  /** Amplitude and speed of the waves, times those of a clear day. */
  public get waveScale(): number {
    return this._field.scale;
  }

  /** How a thing floating on world tile `(x, y)` rides the waves now: its lift (tiles) and tilt. */
  public bob(x: number, y: number): { y: number; tilt: number } {
    return this._field.bob(x, y);
  }

  /** Follows another weather mix, showing its look at once. */
  public setMix(mix: SeaWeatherMix): void {
    this._mix = mix;
    this._look = mix.look(this._clock());
    this._frontDirty = true;
  }

  public setQuality(quality: SeaFxQuality): void {
    if (quality === this._quality) return;
    this._quality = quality;
    this._field.useLayers(quality === 'low' ? LOW_LAYERS : WAVE_LAYERS.length);
    this.resize(this._layout);
  }

  public resize(layout: SurfaceLayout): void {
    this._layout = { width: Math.max(1, layout.width), height: Math.max(1, layout.height) };
    const px = SURFACE_PX[this._quality];
    this._w = Math.max(1, Math.ceil(this._layout.width / px));
    this._h = Math.max(1, Math.ceil(this._layout.height / px));
    for (const canvas of [this._backCanvas, this._frontCanvas]) {
      canvas.width = this._w;
      canvas.height = this._h;
    }
    if (this._back) this._back.imageSmoothingEnabled = false;
    if (this._front) this._front.imageSmoothingEnabled = false;
    this._image = this._back ? this._back.createImageData(this._w, this._h) : null;
    this._pixels = this._image ? new Uint32Array(this._image.data.buffer) : null;
    this._row = new Float32Array(this._w);
    this._nearRow = new Float32Array(this._w);
    this._land = new Float32Array(this._w);
    this._top = new Int32Array(this._w);
    this._topRow = new Int32Array(this._w);
    this._marks = new Uint8Array(this._w * this._h);
    this._drops = [];
    this._ripples = [];
    this._spray = [];
    this._frontDirty = true;
  }

  /** Where the camera looks: screen = world × zoom + (x, y), in css px. */
  public setCamera(camera: Readonly<CameraState>): void {
    this._camera = { x: camera.x, y: camera.y, zoom: Math.max(0.05, camera.zoom) };
  }

  /** Where the beach is (`null`: open sea everywhere). */
  public setShore(shore: SeaShore | null): void {
    if (!shore) {
      this._shore = null;
      return;
    }
    const o = shore.toTile(0, 0);
    const right = shore.toTile(1, 0);
    const down = shore.toTile(0, 1);
    this._shore = { ax: right.x - o.x, ay: down.x - o.x, c: o.x, bx: right.y - o.y, by: down.y - o.y, d: o.y, beach: shore.beachTiles };
  }

  /** The world point (css px at zoom 1) under screen point `(sx, sy)` (css px). */
  public toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this._camera.x) / this._camera.zoom, y: (sy - this._camera.y) / this._camera.zoom };
  }

  /** Tiles from the shore line at a world point: negative on the beach, very large with no beach. */
  public landAt(wx: number, wy: number): number {
    const shore = this._shore;
    if (!shore) return Number.POSITIVE_INFINITY;
    return shore.ax * wx + shore.ay * wy + shore.c - shoreLine(shore.beach, shore.bx * wx + shore.by * wy + shore.d);
  }

  /** The cages and open tiles on the water, in css px of the world at rest. */
  public setCages(cages: readonly CageShape[]): void {
    this._cages = [...cages];
  }

  /** Runs the scene `dtSec` seconds on: waves, clouds, rain, rings, spray and lightning. */
  public step(dtSec: number): void {
    const dt = Math.max(0, Math.min(0.1, dtSec));
    const look = (this._look = this._mix.look(this._clock()));
    this._time += dt;
    this._field.advance(dt, look.waves, look.chop);
    const px = SURFACE_PX[this._quality];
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
      this._water(back, look);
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
    const waterArea = this._layout.width * this._layout.height;
    this._rippleDebt += (look.ripples * limits.share * waterArea * dt) / 100_000;
    for (const ripple of this._ripples) ripple.age += dt;
    this._ripples = this._ripples.filter((ripple) => ripple.age < ripple.life);
    while (this._rippleDebt >= 1) {
      this._rippleDebt -= 1;
      if (this._ripples.length >= limits.ripples) continue;
      const x = this._rand() * this._w;
      const y = this._rand() * this._h;
      if (this._onSand(x, y)) continue;
      this._ripples.push({ x, y, age: 0, life: 0.5 + this._rand() * 0.35 });
    }
  }

  private _stepSpray(look: SeaLook, dt: number, px: number): void {
    const limits = LIMITS[this._quality];
    const waterArea = this._layout.width * this._layout.height;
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
      const x = this._rand() * this._w;
      const y = this._rand() * this._h;
      if (this._onSand(x, y)) continue;
      this._spray.push({ x, y, vx: (40 + this._rand() * 80) / px, vy: -(60 + this._rand() * 90) / px, age: 0, life: 0.5 + this._rand() * 0.4 });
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
    const rows = power > 0.5 ? Math.round((this._h * 0.3 * power) / 2) : 0;
    this._strike = { age: 0, power, runs: rows > 0 ? boltRuns(rows, this._rand) : [], x: Math.round(this._w * (0.1 + this._rand() * 0.8)) };
  }

  /** Art pixel `(x, y)` of the screen lies on the beach. */
  private _onSand(x: number, y: number): boolean {
    const px = SURFACE_PX[this._quality];
    const world = this.toWorld(x * px, y * px);
    return this.landAt(world.x, world.y) < 0;
  }

  // ------------------------------------------------------------ drawing: behind the tiles

  private _water(ctx: CanvasRenderingContext2D, look: SeaLook): void {
    const image = this._image;
    const pixels = this._pixels;
    if (!image || !pixels) return;
    const px = SURFACE_PX[this._quality];
    const rows = this._h;
    const width = this._w;
    const camera = this._camera;
    const zoom = camera.zoom;
    const shore = this._shore;
    this._grid.resize(width, px, this._field.layers.length, camera.x, zoom);
    const top = this._top;
    const topRow = this._topRow;
    const marks = this._marks;
    const land = this._land;
    top.fill(rows);
    topRow.fill(0);
    marks.fill(0);
    let cur = this._row;
    let near = this._nearRow;
    const shine = Math.floor(this._time * 5);
    const foamStep = Math.floor(this._time * 4);
    const dim = 1 - look.dark;
    // Bright turquoise faces on a clear day, greyer ones under a storm sky.
    const tint = Math.max(0.2, 0.72 - look.dark * 1.6);
    // Height (-1..1 after sharpening) from which a crest is white; rougher weather breaks lower down.
    const cap = 0.32 + 0.15 * Math.min(1.2, look.whitecap);
    // Art px of the screen a wave rises, at this zoom.
    const lift = (WAVE_HEIGHT_CSS * look.waves * (1 + 0.25 * look.chop) * zoom) / px;
    const foamDepth = Math.max(1, Math.round((9 * Math.min(1, zoom)) / px));
    // World px between two rows of art pixels, and the steepness of a rise of one wave height over that.
    const rowWorld = px / zoom;
    const slopeK = SLOPE_CSS / rowWorld;
    // Rows of sea past the top and bottom edges, whose crests and troughs reach into view.
    const reach = Math.ceil(lift * 1.3) + 2;
    const body = mixRgb(look.waterFar, look.waterNear, 0.6);
    const deep = mixRgb(body, NAVY, 0.55);
    const face = mixRgb(body, CYAN, tint);
    const mid = mixRgb(body, CYAN, tint * 0.45);
    const bright = mixRgb(body, AQUA, tint);
    const lip = mixRgb(bright, CREST_LIGHT, 0.6);
    const troughShade = 0.5 + look.trough;
    const wash = (0.05 + 0.08 * look.foam) * (1 + 0.6 * look.waves);
    const x0 = (0.5 * px - camera.x) / zoom;
    for (let r = rows - 1 + reach; r >= -reach; r--) {
      const wy = ((r + 0.5) * px - camera.y) / zoom;
      this._grid.row(this._field, wy, 1, cur);
      // The tile coordinates of the first column of this row; each column moves them by a fixed step.
      const tx0 = shore ? shore.ax * x0 + shore.ay * wy + shore.c : 0;
      const ty0 = shore ? shore.bx * x0 + shore.by * wy + shore.d : 0;
      const tStep = rowWorld;
      for (let x = 0; x < width; x++) {
        let h = sharpen(cur[x]);
        let toShore = Number.POSITIVE_INFINITY;
        if (shore) {
          const tx = tx0 + shore.ax * tStep * x;
          const ty = ty0 + shore.bx * tStep * x;
          toShore = tx - shoreLine(shore.beach, ty);
          // The sea shallows towards the beach: the waves flatten out to nothing on the sand.
          if (toShore < SHALLOW_TILES) h *= Math.max(0, toShore / SHALLOW_TILES);
        }
        cur[x] = h;
        land[x] = toShore;
      }
      for (let x = 0; x < width; x++) {
        const h = cur[x];
        const y0 = Math.round(r - h * lift);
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
        const toShore = land[x];
        let cr: number;
        let cg: number;
        let cb: number;
        let foam = false;
        if (toShore < 0) {
          // The beach: dry sand speckled light and dark (fixed to the world, so it does not swim when the camera
          // moves), a few shells, and wet sand along the water.
          const wx = x0 + x * rowWorld;
          const speck = grain(Math.floor(wx / 3), Math.floor(wy / 3), 7);
          [cr, cg, cb] = toShore > -WET_TILES ? WET_SAND : speck < 0.07 ? SAND_DARK : speck > 0.93 ? SAND_LIGHT : SAND;
          if (toShore <= -WET_TILES && grain(Math.floor(wx / 7), Math.floor(wy / 7), 3) < 0.012) [cr, cg, cb] = SHELL;
        } else {
          // Rising away from the viewer: the face of a wave, turned towards us.
          const slope = (h - near[x]) * slopeK;
          foam = h > cap || (h > cap - 0.08 && grain(x, r, foamStep) < (h - cap + 0.08) * 8);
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
          if (!foam && toShore < SHALLOW_TILES) {
            const s = Math.pow(1 - toShore / SHALLOW_TILES, 1.5) * 0.7;
            cr += (SHALLOW[0] - cr) * s;
            cg += (SHALLOW[1] - cg) * s;
            cb += (SHALLOW[2] - cb) * s;
          }
          // Foam lapping on the sand, washing up and back with the waves.
          if (toShore < wash * (0.55 + 0.45 * Math.sin(this._time * 1.7 * look.waves + (wy + x * rowWorld) * 0.02))) {
            foam = grain(x, r, foamStep) < 0.85;
            if (foam) [cr, cg, cb] = FOAM;
          }
          if (!foam && look.sun > 0.02 && h > cap - 0.2 && grain(x, r, shine) < look.sun * 0.01) {
            // Glints of the sun sparkle on the crests.
            foam = true;
            [cr, cg, cb] = FOAM;
          }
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
    }
    // Nothing left unpainted, whatever the waves do at the edges.
    const fill = pack(body[0], body[1], body[2], dim);
    for (let x = 0; x < width; x++) for (let y = 0; y < Math.min(top[x], rows); y++) pixels[y * width + x] = fill;
    this._crestEdges(pixels, marks, dim);
    ctx.putImageData(image, 0, 0);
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
    const { x: camX, y: camY, zoom } = this._camera;
    const sx = (wx: number) => (wx * zoom + camX) / px;
    const sy = (wy: number) => (wy * zoom + camY) / px;
    ctx.fillStyle = css([6, 26, 44], 0.2 * (1 - look.dark * 0.5));
    ctx.beginPath();
    for (const cage of this._cages) {
      if (!cage.cage) continue;
      const lift = -this._field.bob(cage.x, cage.y).y;
      const drop = 5 + Math.max(0, lift) * 0.8;
      diamond(sx(cage.x), sy(cage.y + drop), (cage.w * 0.5 * zoom) / px, (cage.h * 0.5 * zoom) / px);
    }
    ctx.fill();
    // Foam where the waves meet the floats: dots along the rim of each cage.
    const step = Math.floor(this._time * 4 * look.waves);
    ctx.fillStyle = css(FOAM, 0.85);
    ctx.beginPath();
    this._cages.forEach((cage, index) => {
      if (!cage.cage) return;
      const hw = (cage.w * 0.5 * zoom) / px + 1;
      const hh = (cage.h * 0.5 * zoom) / px + 1;
      const cx = sx(cage.x);
      const cy = sy(cage.y - this._field.bob(cage.x, cage.y).y * 0.3);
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
}
