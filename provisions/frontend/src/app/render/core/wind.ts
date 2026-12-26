import { Weather } from '@farming/index';
import { RenderConfigValues, WindConfig } from '../config/render.config';

/** A strong wind as it blows right now. */
export interface Gust {
  /** 0 (calm) .. 1 (full strength). */
  strength: number;
  wind: WindConfig;
}

const FULL_TURN = Math.PI * 2;
/** A gust swells and drops this much slower than the plants sway, down to this part of the full lean. */
const SWELL_RATE = 0.37;
const SWELL_DEPTH = 0.3;

/**
 * Wind of the current weather, or the breeze of the season in weather without one: rises and settles over `windFadeMs`,
 * also when one wind follows another. It keeps its own clock, which runs faster in a
 * strong wind, so plants change pace without jumping.
 */
export class Wind {
  private _weather: Weather = 'sunny';
  private _breeze: WindConfig | undefined;
  /** The wind the weather or the breeze asks for; the one blowing turns into it. */
  private _target: WindConfig | undefined;
  private _wind: WindConfig | undefined;
  private _strength = 0;
  private _timeMs = 0;

  constructor(private readonly _config: RenderConfigValues) {
    this._retarget();
  }

  /** Time for everything that sways. */
  public get timeMs(): number {
    return this._timeMs;
  }

  /** `undefined` in calm weather. */
  public get gust(): Gust | undefined {
    return this._wind && this._strength > 0 ? { strength: this._strength, wind: this._wind } : undefined;
  }

  public setWeather(weather: Weather): void {
    this._weather = weather;
    this._retarget();
  }

  /** Wind on days whose weather has none of its own. */
  public setBreeze(breeze: WindConfig | undefined): void {
    this._breeze = breeze;
    this._retarget();
  }

  public update(deltaMs: number): void {
    const target = this._target;
    const step = deltaMs / this._config.weather.windFadeMs;
    // The old wind settles as it was before a new one rises, so plants never jump from one lean to another.
    if (this._strength === 0) this._wind = target;
    this._strength = target && target === this._wind ? Math.min(1, this._strength + step) : Math.max(0, this._strength - step);
    this._timeMs += deltaMs * (1 + ((this._wind?.swaySpeed ?? 1) - 1) * this._strength);
  }

  private _retarget(): void {
    this._target = this._config.weather.wind[this._weather] ?? this._breeze;
  }
}

/** Sway and lean of one plant in radians, at a moment of the wind's clock. `idle` (0..1) is how much it sways in calm weather. */
export function swayAngles(timeMs: number, phase: number, idle: number, config: RenderConfigValues, gust?: Gust): { sway: number; lean: number } {
  const { idleSwayDegrees, idleSwayPeriodMs } = config.tree;
  const toRadians = Math.PI / 180;
  const turn = (timeMs / idleSwayPeriodMs) * FULL_TURN;
  const scale = gust ? idle + (gust.wind.swayScale - idle) * gust.strength : idle;
  const sway = Math.sin(turn + phase) * idleSwayDegrees * scale * toRadians;
  if (!gust) return { sway, lean: 0 };
  const swell = 1 - SWELL_DEPTH * (0.5 + 0.5 * Math.sin(turn * SWELL_RATE + phase));
  return { sway, lean: gust.wind.leanDegrees * gust.strength * swell * toRadians };
}
