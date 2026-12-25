import { SEA_WEATHERS, SeaWeather } from '@aquaculture/index';

/** A colour as red, green, blue (0..255). */
export type Rgb = readonly [number, number, number];

/**
 * How one weather looks on the sea surface and underwater. Every field is a number or a colour, so two looks blend
 * field by field while the weather changes (`SeaWeatherMix`).
 */
export interface SeaLook {
  /** Wave amplitude and speed, times those of a clear day. */
  waves: number;
  /** How irregular the waves are, 0 (even swells) .. 1 (storm sea). */
  chop: number;
  skyTop: Rgb;
  skyBottom: Rgb;
  /** Water at the horizon and right in front. */
  waterFar: Rgb;
  waterNear: Rgb;
  /** Light on the wave crests and shade in the troughs, 0..1. */
  crest: number;
  trough: number;
  /** Height of a crest (0..1 of the wave) from which it breaks white; 1 or more: never. */
  whitecap: number;
  /** Foam around the cages and on the shores, 0..1. */
  foam: number;
  /** Sun, its reflection and the glints on the water, 0..1. */
  sun: number;
  /** Cloud cover and how dark the clouds are, 0..1. */
  clouds: number;
  cloudDark: number;
  /** Darkness over the whole surface, 0..1. */
  dark: number;
  /** Drops per 10 000 css px², how far they lean (px sideways per px down) and how fast they fall (css px/s). */
  rain: number;
  rainSlant: number;
  rainSpeed: number;
  /** Raindrop rings per second per 100 000 css px² of water. */
  ripples: number;
  /** Spray thrown off the whitecaps, particles per second per 100 000 css px². */
  spray: number;
  /** Lightning strikes per minute, and how bright the nearest one is, 0..1. */
  strikes: number;
  strikePower: number;
  /** Underwater: light (1 is a clear day), strength of the current, murk (0..1), drift speed and sway of the plants. */
  uwLight: number;
  uwCurrent: number;
  uwMurk: number;
  uwDrift: number;
  uwSway: number;
  uwTop: Rgb;
  uwBottom: Rgb;
}

/** Wave amplitude and speed of each weather, relative to Clear (100%, 130%, 160%). */
export const SEA_WAVE_SCALE: Readonly<Record<SeaWeather, number>> = { clear: 1, rain: 1.3, storm: 1.6 };

/** How long a change of weather takes to cross-fade. */
export const SEA_WEATHER_FADE_MS = 4000;

export const SEA_LOOKS: Readonly<Record<SeaWeather, SeaLook>> = {
  clear: {
    waves: SEA_WAVE_SCALE.clear,
    chop: 0,
    skyTop: [86, 170, 232],
    skyBottom: [196, 232, 248],
    waterFar: [82, 168, 214],
    waterNear: [34, 104, 170],
    crest: 0.55,
    trough: 0.35,
    whitecap: 1.2,
    foam: 0.35,
    sun: 1,
    clouds: 0.25,
    cloudDark: 0,
    dark: 0,
    rain: 0,
    rainSlant: 0.1,
    rainSpeed: 520,
    ripples: 0,
    spray: 0,
    strikes: 0,
    strikePower: 0,
    uwLight: 1,
    uwCurrent: 1,
    uwMurk: 0,
    uwDrift: 1,
    uwSway: 1,
    uwTop: [58, 170, 210],
    uwBottom: [22, 86, 128],
  },
  rain: {
    waves: SEA_WAVE_SCALE.rain,
    chop: 0.35,
    skyTop: [112, 132, 154],
    skyBottom: [168, 184, 198],
    waterFar: [76, 136, 172],
    waterNear: [30, 82, 128],
    crest: 0.5,
    trough: 0.4,
    whitecap: 0.86,
    foam: 0.6,
    sun: 0,
    clouds: 0.75,
    cloudDark: 0.35,
    dark: 0.08,
    rain: 2.2,
    rainSlant: 0.18,
    rainSpeed: 620,
    ripples: 26,
    spray: 0,
    strikes: 0.8,
    strikePower: 0.45,
    uwLight: 0.75,
    uwCurrent: 1.7,
    uwMurk: 0.1,
    uwDrift: 1.7,
    uwSway: 1.6,
    uwTop: [50, 134, 168],
    uwBottom: [18, 70, 104],
  },
  storm: {
    waves: SEA_WAVE_SCALE.storm,
    chop: 1,
    skyTop: [40, 46, 62],
    skyBottom: [88, 98, 116],
    waterFar: [52, 92, 118],
    waterNear: [18, 46, 72],
    crest: 0.6,
    trough: 0.5,
    whitecap: 0.62,
    foam: 1,
    sun: 0,
    clouds: 1,
    cloudDark: 0.85,
    dark: 0.22,
    rain: 5.5,
    rainSlant: 0.5,
    rainSpeed: 900,
    ripples: 40,
    spray: 60,
    strikes: 5,
    strikePower: 1,
    uwLight: 0.45,
    uwCurrent: 2.8,
    uwMurk: 0.32,
    uwDrift: 3.2,
    uwSway: 2.8,
    uwTop: [34, 84, 106],
    uwBottom: [12, 38, 56],
  },
};

export type SeaWeights = Record<SeaWeather, number>;

function only(weather: SeaWeather): SeaWeights {
  return { clear: weather === 'clear' ? 1 : 0, rain: weather === 'rain' ? 1 : 0, storm: weather === 'storm' ? 1 : 0 };
}

function smooth(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** The looks of the weathers blended by `weights` (which add up to 1), field by field. */
export function blendLooks(weights: SeaWeights): SeaLook {
  const look = {} as Record<keyof SeaLook, number | Rgb>;
  for (const key of Object.keys(SEA_LOOKS.clear) as (keyof SeaLook)[]) {
    const first = SEA_LOOKS.clear[key];
    if (typeof first === 'number') {
      look[key] = SEA_WEATHERS.reduce((sum, weather) => sum + (SEA_LOOKS[weather][key] as number) * weights[weather], 0);
    } else {
      look[key] = [0, 1, 2].map((i) => SEA_WEATHERS.reduce((sum, weather) => sum + (SEA_LOOKS[weather][key] as Rgb)[i] * weights[weather], 0)) as unknown as Rgb;
    }
  }
  return look as unknown as SeaLook;
}

/**
 * The weather as the scenes draw it: a cross-fade from what was shown towards the weather of now, over
 * `SEA_WEATHER_FADE_MS`, never a jump. It depends on time only (not on frames), so the sea surface and the Underwater
 * View can read one mix at once and always agree, and opening the Underwater View mid-change carries on the same fade.
 */
export class SeaWeatherMix {
  private _from: SeaWeights;
  private _to: SeaWeather;
  private _start = Number.NEGATIVE_INFINITY;

  constructor(
    weather: SeaWeather = 'clear',
    private readonly _fadeMs = SEA_WEATHER_FADE_MS,
  ) {
    this._to = weather;
    this._from = only(weather);
  }

  /** The weather it is fading to, or shows. */
  public get target(): SeaWeather {
    return this._to;
  }

  /** Starts the fade to `weather` from what shows at `now`; nothing changes when it is already the target. */
  public set(weather: SeaWeather, now: number): void {
    if (weather === this._to) return;
    this._from = this.weights(now);
    this._to = weather;
    this._start = now;
  }

  /** Shows `weather` at once (a screen just opened on it). */
  public snap(weather: SeaWeather): void {
    this._to = weather;
    this._from = only(weather);
    this._start = Number.NEGATIVE_INFINITY;
  }

  /** How much of each weather shows at `now`; they add up to 1. */
  public weights(now: number): SeaWeights {
    const t = this._fadeMs <= 0 ? 1 : smooth((now - this._start) / this._fadeMs);
    const to = only(this._to);
    return { clear: this._from.clear + (to.clear - this._from.clear) * t, rain: this._from.rain + (to.rain - this._from.rain) * t, storm: this._from.storm + (to.storm - this._from.storm) * t };
  }

  public look(now: number): SeaLook {
    return blendLooks(this.weights(now));
  }

  /** The fade is over at `now`. */
  public settled(now: number): boolean {
    return now - this._start >= this._fadeMs;
  }
}

/** `rgb()` / `rgba()` text of a colour for the canvas. */
export function css(color: Rgb, alpha = 1): string {
  const [r, g, b] = color.map((n) => Math.round(Math.min(255, Math.max(0, n))));
  return alpha >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${Math.max(0, alpha).toFixed(3)})`;
}

/** `a` turned towards `b` by `t` (0..1). */
export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
