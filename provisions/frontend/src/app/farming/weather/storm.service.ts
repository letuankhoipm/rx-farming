import { StormConfig, StormConfigValues } from '../config/weather.config';
import { EventBus } from '../events/planting-events';
import { CropRegistry } from '../crops/crop-registry';
import { PlotGrid } from '../land/plot-grid';
import { DoomedCrop, isOrnamentalCrop, Plot, StormState } from '../model/types';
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

/**
 * The storm itself: how long it lasts and which crops it kills. `EnvironmentService` decides when one starts and moves it
 * on through real time. The crops to die are picked when it starts, and die one at a time once the field has been under
 * water for a while (`firstDeathMs`, then `deathGapMs` apart).
 */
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

  /** Starts a storm on `day`, for at most `maxDays`, and picks its share of the uncovered crops, once for the whole storm. */
  public start(day: number, maxDays = Number.POSITIVE_INFINITY): void {
    const { min, max } = this._config.durationDays;
    const daysLeft = Math.min(this._rng.int(min, max), maxDays);
    this._storm = { startedOnDay: day, daysLeft };
    this._bus.emit({ type: 'StormStarted', day, days: daysLeft });
    const doomed = this._pickCrops();
    if (doomed.length) Object.assign(this._storm, { doomed, msToNextDeath: this._config.firstDeathMs });
  }

  /** Moves the storm on by `ms` of real time: the crops whose time has come die. */
  public advance(ms: number): void {
    const storm = this._storm;
    if (!storm?.doomed || !(ms > 0)) return;
    let left = (storm.msToNextDeath ?? 0) - ms;
    // After a long gap several are due at once.
    while (left <= 0 && storm.doomed) {
      this._killNext(storm);
      left += this._rng.int(this._config.deathGapMs.min, this._config.deathGapMs.max);
    }
    if (storm.doomed) storm.msToNextDeath = left;
  }

  /** Counts a day that ended: the crops still standing die in the night. Returns true when that was the storm's last day; `day` is the one that begins. */
  public passDay(day: number): boolean {
    if (this._storm) while (this._storm.doomed) this._killNext(this._storm);
    if (!this._storm || --this._storm.daysLeft > 0) return false;
    this._storm = null;
    this._bus.emit({ type: 'StormEnded', day });
    return true;
  }

  /** Goes on with a saved storm: the crops it had yet to kill still die, no other. */
  public restore(storm: StormState | null): void {
    this._storm = storm && { ...storm, ...(storm.doomed && { doomed: storm.doomed.map((crop) => ({ ...crop })) }) };
  }

  /** Ends the storm before its time (dev tools); the crops it had yet to kill are spared. */
  public stop(day: number): void {
    if (!this._storm) return;
    this._storm = null;
    this._bus.emit({ type: 'StormEnded', day });
  }

  /** Picks `round(n × rate)` of the n living, uncovered crops of each type, in a random order of death. */
  private _pickCrops(): DoomedCrop[] {
    const livingByCrop = new Map<string, Plot[]>();
    for (const plot of this._grid.plots()) {
      if (!plot.crop || plot.crop.withered || plot.crop.covered || isOrnamentalCrop(this._registry, plot.crop)) continue;
      const living = livingByCrop.get(plot.crop.cropId);
      if (living) living.push(plot);
      else livingByCrop.set(plot.crop.cropId, [plot]);
    }

    const doomed: Plot[] = [];
    livingByCrop.forEach((living, cropId) => {
      const { min, max } = this._registry.get(cropId)?.stormDeathRate ?? this._config.deathRate;
      const rate = this._rng.int(Math.round(min * RATE_STEPS), Math.round(max * RATE_STEPS)) / RATE_STEPS;
      const deaths = Math.round(living.length * rate);
      for (let i = 0; i < deaths; i++) {
        const pick = this._rng.int(i, living.length - 1);
        [living[i], living[pick]] = [living[pick], living[i]];
        doomed.push(living[i]);
      }
    });
    // Types die mixed, not one after the other.
    for (let i = 0; i < doomed.length - 1; i++) {
      const pick = this._rng.int(i, doomed.length - 1);
      [doomed[i], doomed[pick]] = [doomed[pick], doomed[i]];
    }
    return doomed.map(({ x, y, crop }) => ({ x, y, cropId: crop!.cropId, plantedOnDay: crop!.plantedOnDay }));
  }

  /** The next doomed crop dies if it still stands there: one harvested for good, cleared, replaced or dead by now is spared. */
  private _killNext(storm: StormState): void {
    const next = storm.doomed!.shift()!;
    if (!storm.doomed!.length) {
      delete storm.doomed;
      delete storm.msToNextDeath;
    }
    const crop = this._grid.get(next.x, next.y)?.crop;
    if (!crop || crop.withered || crop.covered || crop.cropId !== next.cropId || crop.plantedOnDay !== next.plantedOnDay) return;
    crop.withered = true;
    this._bus.emit({ type: 'CropWithered', x: next.x, y: next.y, cropId: crop.cropId, reason: 'storm' });
  }
}
