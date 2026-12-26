/** One train of waves: its direction (radians, 0 runs to the right), wavelength and speed in css px, and its share of the height. */
export interface WaveLayer {
  angle: number;
  length: number;
  speed: number;
  amp: number;
}

/**
 * Wave trains of the bay, longest first, at different speeds, with wavelengths that share no common measure, so their
 * sum never visibly repeats. They run mostly down the screen (angles near pi/2), so the crests lie across it in rows that
 * roll towards the viewer; the slight differences of direction break each row into longer and shorter crests. Low
 * quality keeps the first `LOW_LAYERS`.
 */
export const WAVE_LAYERS: readonly WaveLayer[] = [
  { angle: 1.5, length: 211, speed: 24, amp: 1 },
  { angle: 1.78, length: 127, speed: 30, amp: 0.5 },
  { angle: 1.2, length: 79, speed: 37, amp: 0.24 },
  { angle: 2.05, length: 47, speed: 46, amp: 0.12 },
];

export const LOW_LAYERS = 2;

/** A slow swell that makes storm waves rise and fall in groups. */
const GROUP: WaveLayer = { angle: 0.6, length: 611, speed: 13, amp: 1 };

/** Css px a cage rises and sinks on a clear day, and degrees it tilts at most; both grow with the waves. */
export const BOB_PX = 3;
export const TILT_DEG = 2.2;
/** Css px between the two points a cage's tilt is measured from. */
const TILT_SPAN = 24;

/**
 * The height of the sea at any point, the sum of `WAVE_LAYERS`. Each train keeps its own phase, moved on by its speed
 * times the wave scale of the weather, so a change of weather changes how fast the waves run without a jump. Heights
 * are -1..1 times the scale; `chop` (storm) lifts some groups of waves and flattens others.
 */
export class WaveField {
  private readonly _phases: number[];
  private _groupPhase = 0;
  private _scale = 1;
  private _chop = 0;

  constructor(private _layers: readonly WaveLayer[] = WAVE_LAYERS) {
    this._phases = _layers.map((_, i) => i * 1.7);
  }

  public get layers(): readonly WaveLayer[] {
    return this._layers;
  }

  /** The phase of each train, in radians. */
  public get phases(): readonly number[] {
    return this._phases;
  }

  public get groupPhase(): number {
    return this._groupPhase;
  }

  /** Amplitude and speed, times those of a clear day. */
  public get scale(): number {
    return this._scale;
  }

  public get chop(): number {
    return this._chop;
  }

  /** Keeps the first `count` trains (low quality); their phases go on where they were. */
  public useLayers(count: number): void {
    this._layers = WAVE_LAYERS.slice(0, Math.max(1, count));
    while (this._phases.length < this._layers.length) this._phases.push(this._phases.length * 1.7);
  }

  /** Runs the waves `dtSec` seconds on at `scale` times the clear speed, with `chop` irregularity. */
  public advance(dtSec: number, scale: number, chop: number): void {
    this._scale = scale;
    this._chop = chop;
    this._layers.forEach((layer, i) => (this._phases[i] = (this._phases[i] + ((2 * Math.PI) / layer.length) * layer.speed * scale * dtSec) % (2 * Math.PI * 1000)));
    this._groupPhase = (this._groupPhase + ((2 * Math.PI) / GROUP.length) * GROUP.speed * scale * dtSec) % (2 * Math.PI * 1000);
  }

  /** Height of the sea at css px (x, y), -1..1 before the scale; not times the scale. */
  public shape(x: number, y: number): number {
    let sum = 0;
    let total = 0;
    this._layers.forEach((layer, i) => {
      const k = (2 * Math.PI) / layer.length;
      sum += layer.amp * Math.sin(k * (x * Math.cos(layer.angle) + y * Math.sin(layer.angle)) - this._phases[i]);
      total += layer.amp;
    });
    const k = (2 * Math.PI) / GROUP.length;
    const group = Math.sin(k * (x * Math.cos(GROUP.angle) + y * Math.sin(GROUP.angle)) - this._groupPhase);
    return (sum / total) * (1 + this._chop * 0.45 * group);
  }

  /** How far a cage at (x, y) is lifted (css px, up is negative) and tilted (degrees) by the waves now. */
  public bob(x: number, y: number): { y: number; tilt: number } {
    const lift = -this.shape(x, y) * BOB_PX * this._scale;
    const slope = (this.shape(x + TILT_SPAN / 2, y) - this.shape(x - TILT_SPAN / 2, y)) / 2;
    return { y: lift, tilt: Math.max(-1, Math.min(1, slope)) * TILT_DEG * this._scale };
  }
}

/**
 * The same sum as `WaveField.shape`, for a whole grid of pixels at once. A train's height `sin(A(x) + B(y))` splits into
 * `sin A cos B + cos A sin B`, so the column parts are worked out once per size and only the row parts each frame:
 * a few multiplications per pixel, fast enough for every pixel of the water.
 */
export class WaveGrid {
  private _cols: { sin: Float32Array; cos: Float32Array }[] = [];
  private _groupCols = { sin: new Float32Array(0), cos: new Float32Array(0) };
  private _width = 0;
  private _px = 1;
  private _count = 0;
  private _offset = 0;
  private _zoom = 1;

  /**
   * Columns of `width` pixels, each `px` css px wide on screen; `count` trains. With a camera, column `x` lies on the sea
   * at `((x + 0.5) * px - offset) / zoom`: the camera's x and zoom.
   */
  public resize(width: number, px: number, count: number, offset = 0, zoom = 1): void {
    if (width === this._width && px === this._px && count === this._count && offset === this._offset && zoom === this._zoom) return;
    this._width = width;
    this._px = px;
    this._count = count;
    this._offset = offset;
    this._zoom = zoom;
    const column = (layer: WaveLayer) => {
      const sin = new Float32Array(width);
      const cos = new Float32Array(width);
      const k = ((2 * Math.PI) / layer.length) * Math.cos(layer.angle);
      for (let x = 0; x < width; x++) {
        const at = ((x + 0.5) * px - offset) / zoom;
        sin[x] = Math.sin(k * at);
        cos[x] = Math.cos(k * at);
      }
      return { sin, cos };
    };
    this._cols = WAVE_LAYERS.slice(0, count).map(column);
    this._groupCols = column(GROUP);
  }

  /**
   * Heights of one row at css px `y` into `out` (one per column), the way `field.shape` gives them. `rowScale`
   * multiplies the row's heights (waves look smaller towards the horizon).
   */
  public row(field: WaveField, y: number, rowScale: number, out: Float32Array): void {
    const layers = field.layers;
    const count = Math.min(layers.length, this._cols.length);
    const rowSin = new Array<number>(count);
    const rowCos = new Array<number>(count);
    let total = 0;
    for (let i = 0; i < count; i++) {
      const layer = layers[i];
      const b = ((2 * Math.PI) / layer.length) * y * Math.sin(layer.angle) - field.phases[i];
      rowSin[i] = Math.sin(b) * layer.amp;
      rowCos[i] = Math.cos(b) * layer.amp;
      total += layer.amp;
    }
    const gb = ((2 * Math.PI) / GROUP.length) * y * Math.sin(GROUP.angle) - field.groupPhase;
    const chop = field.chop * 0.45;
    const gSin = Math.sin(gb) * chop;
    const gCos = Math.cos(gb) * chop;
    const norm = rowScale / total;
    for (let x = 0; x < this._width; x++) {
      let sum = 0;
      for (let i = 0; i < count; i++) {
        const col = this._cols[i];
        sum += col.sin[x] * rowCos[i] + col.cos[x] * rowSin[i];
      }
      out[x] = sum * norm * (1 + this._groupCols.sin[x] * gCos + this._groupCols.cos[x] * gSin);
    }
  }
}
