import { StormConfig, StormConfigValues } from '../config/weather.config';
import { EventBus } from '../events/planting-events';
import { CropRegistry } from '../logic/crop-registry';
import { PlotGrid } from '../model/plot-grid';
import { Plot, StormState } from '../model/types';
import { Rng } from '../ports/ports';

/** `Rng` only rolls integers: rates are rolled in steps of 1 / RATE_STEPS. */
const RATE_STEPS = 10_000;

export interface StormServiceDeps {
  grid: PlotGrid;
  registry: CropRegistry;
  rng: Rng;
  bus: EventBus;
  config?: StormConfigValues;
}

/** The storm itself: how long it lasts and which crops it kills. `EnvironmentService` decides when one starts. */
export class StormService {
  private readonly _grid: PlotGrid;
  private readonly _registry: CropRegistry;
  private readonly _rng: Rng;
  private readonly _bus: EventBus;
  private readonly _config: StormConfigValues;

  private _storm: StormState | null = null;

  constructor(deps: StormServiceDeps) {
    this._grid = deps.grid;
    this._registry = deps.registry;
    this._rng = deps.rng;
    this._bus = deps.bus;
    this._config = deps.config ?? StormConfig;
  }

  /** The storm that is raging, or `null`. */
  public get state(): Readonly<StormState> | null {
    return this._storm;
  }

  /** Starts a storm on `day`, for at most `maxDays`, and kills its share of the uncovered crops, once for the whole storm. */
  public start(day: number, maxDays = Number.POSITIVE_INFINITY): void {
    const { min, max } = this._config.durationDays;
    const daysLeft = Math.min(this._rng.int(min, max), maxDays);
    this._storm = { startedOnDay: day, daysLeft };
    this._bus.emit({ type: 'StormStarted', day, days: daysLeft });
    this._killCrops();
  }

  /** Counts a day that ended. Returns true when that was the storm's last day; `day` is the one that begins. */
  public passDay(day: number): boolean {
    if (!this._storm || --this._storm.daysLeft > 0) return false;
    this._storm = null;
    this._bus.emit({ type: 'StormEnded', day });
    return true;
  }

  /** Goes on with a saved storm. Its crops already died when it started, so nothing is killed again. */
  public restore(storm: StormState | null): void {
    this._storm = storm && { ...storm };
  }

  /** Ends the storm before its time (dev tools). */
  public stop(day: number): void {
    if (!this._storm) return;
    this._storm = null;
    this._bus.emit({ type: 'StormEnded', day });
  }

  private _killCrops(): void {
    const livingByCrop = new Map<string, Plot[]>();
    for (const plot of this._grid.plots) {
      if (!plot.crop || plot.crop.withered || plot.crop.covered) continue;
      const living = livingByCrop.get(plot.crop.cropId);
      if (living) living.push(plot);
      else livingByCrop.set(plot.crop.cropId, [plot]);
    }

    const doomed = new Set<Plot>();
    livingByCrop.forEach((living, cropId) => {
      const { min, max } = this._registry.get(cropId)?.stormDeathRate ?? this._config.deathRate;
      const rate = this._rng.int(Math.round(min * RATE_STEPS), Math.round(max * RATE_STEPS)) / RATE_STEPS;
      const deaths = Math.round(living.length * rate);
      for (let i = 0; i < deaths; i++) {
        const pick = this._rng.int(i, living.length - 1);
        [living[i], living[pick]] = [living[pick], living[i]];
        doomed.add(living[i]);
      }
    });

    for (const plot of this._grid.plots) {
      if (!doomed.has(plot)) continue;
      plot.crop!.withered = true;
      this._bus.emit({ type: 'CropWithered', x: plot.x, y: plot.y, cropId: plot.crop!.cropId, reason: 'storm' });
    }
  }
}
