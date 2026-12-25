import { EffectsQuality } from '@settings/index';

/** How much the Sea bay scenes draw: `low` has fewer wave layers, particles and decorations, and bigger pixels. */
export type SeaFxQuality = 'high' | 'low';

/** Average frame time above which `auto` steps down to `low`: slower than about 45 frames a second. */
export const SLOW_FRAME_MS = 22;
/** Frames averaged before deciding. */
const WINDOW = 90;
/** A longer frame is a pause (another tab, a breakpoint), not a slow device. */
const PAUSE_MS = 250;

/**
 * The quality the scenes draw at, from the `effectsQuality` setting: `high` and `low` stay as chosen; `auto` starts high
 * and steps down to low for good once frames run slow, so the target of 60 frames a second holds on small devices.
 */
export class SeaFxBudget {
  private _quality: SeaFxQuality = 'high';
  private _adaptive = true;
  private _sum = 0;
  private _frames = 0;

  constructor(setting: EffectsQuality = 'auto') {
    this.setSetting(setting);
  }

  public get quality(): SeaFxQuality {
    return this._quality;
  }

  public setSetting(setting: EffectsQuality): void {
    this._adaptive = setting === 'auto';
    this._quality = setting === 'low' ? 'low' : 'high';
    this._sum = 0;
    this._frames = 0;
  }

  /** Counts one frame of `dtMs`; returns whether the quality just stepped down. */
  public frame(dtMs: number): boolean {
    if (!this._adaptive || this._quality === 'low' || dtMs > PAUSE_MS) return false;
    this._sum += dtMs;
    this._frames += 1;
    if (this._frames < WINDOW) return false;
    const slow = this._sum / this._frames > SLOW_FRAME_MS;
    this._sum = 0;
    this._frames = 0;
    if (slow) this._quality = 'low';
    return slow;
  }
}

/** The `effectsQuality` setting as a value the scenes take; anything else counts as `auto`. */
export function effectsQuality(value: unknown): EffectsQuality {
  return value === 'high' || value === 'low' ? value : 'auto';
}
