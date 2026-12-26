import { PestConfig, PestConfigValues } from '../config/pest.config';
import { SeasonConfig, SeasonConfigValues } from '../config/season.config';
import { EventBus } from '../events/planting-events';
import { PlotGrid } from '../land/plot-grid';
import { CropDefinition, CropInstance, GrowthModifier, Plot, Season } from '../model/types';
import { Calendar, GameClock, Rng, WeatherSource } from '../ports/ports';
import { fertilizerGrowthRate } from '../fertilizer/fertilizer';
import { CropRegistry } from '../crops/crop-registry';
import { rollFruitSet } from '../crops/fruit-set';

export interface GrowthServiceDeps {
  grid: PlotGrid;
  registry: CropRegistry;
  calendar: Calendar;
  clock: GameClock;
  bus: EventBus;
  /** Extension hook (§12): applied in order between "is watered" and "advance". */
  growthModifiers?: readonly GrowthModifier[];
  /** Rolls the fruit clusters of `fruitSet` crops on ripening; without it they are rolled at harvest. */
  rng?: Rng;
  /** Weather at ripening shifts the fruit set, and `growthDays` sets what a day is worth; without it only the season counts. */
  weather?: WeatherSource;
  /** Growth in a season the crop does not prefer. */
  seasons?: Pick<SeasonConfigValues, 'offSeasonGrowthRate'>;
  /** Growth of an infested crop. */
  pests?: Pick<PestConfigValues, 'growthRate'>;
}

/** Growth is counted in fractions of a day; this drops the rounding errors of adding them up. */
const DAY_PRECISION = 1e6;

/** Day rollover (§6.2). Growth advances in real-time between day boundaries. */
export class GrowthService {
  private readonly _grid: PlotGrid;
  private readonly _registry: CropRegistry;
  private readonly _calendar: Calendar;
  private readonly _clock: GameClock;
  private readonly _bus: EventBus;
  private readonly _growthModifiers: readonly GrowthModifier[];
  private readonly _rng?: Rng;
  private readonly _weather?: WeatherSource;
  private readonly _offSeasonRate: number;
  private readonly _pestRate: number;

  constructor(deps: GrowthServiceDeps) {
    this._grid = deps.grid;
    this._registry = deps.registry;
    this._calendar = deps.calendar;
    this._clock = deps.clock;
    this._bus = deps.bus;
    this._growthModifiers = deps.growthModifiers ?? [];
    this._rng = deps.rng;
    this._weather = deps.weather;
    this._offSeasonRate = (deps.seasons ?? SeasonConfig).offSeasonGrowthRate;
    this._pestRate = (deps.pests ?? PestConfig).growthRate;
  }

  /**
   * Sets the fruit clusters of a ripe `fruitSet` crop that has none yet, from the current season and weather. Growth
   * does this on ripening; call it after moving a crop to its last stage by hand (dev tools, demo farms).
   */
  public setFruit(crop: CropInstance): void {
    const definition = this._registry.get(crop.cropId);
    if (!definition?.fruitSet || !this._rng || crop.withered || crop.fruitCount !== undefined) return;
    if (crop.stageIndex !== definition.stages.length - 1) return;
    crop.fruitCount = rollFruitSet(definition.fruitSet, this._calendar.currentSeason, this._weather?.weather, this._rng);
  }

  /**
   * Updates growth progress in real-time. Call this on each frame/tick.
   * Advances stage when progress reaches 1, but only for watered crops.
   * Returns the number of stage advances that occurred.
   */
  public tick(): number {
    const now = this._clock.now;
    let advances = 0;

    for (const plot of this._grid.plots()) {
      const crop = plot.crop;
      if (!crop || crop.withered) continue;

      const definition = this._registry.get(crop.cropId);
      if (!definition) continue;

      // Mature crops do not grow; one loaded or placed without its fruit set gets it here.
      if (crop.stageIndex >= definition.stages.length - 1) {
        this.setFruit(crop);
        continue;
      }

      // Initialize real-time tracking
      if (!crop.plantedAtRealTime) {
        crop.plantedAtRealTime = now;
        crop.stageProgress = 0;
      }

      // Calculate delta time since last tick
      const elapsed = now - crop.plantedAtRealTime;
      const previousProgress = crop.stageProgress ?? 0;

      // Only grow if watered (or modifier says so)
      const watered = this._growthModifiers.reduce(
        (isWatered, modify) => modify(isWatered, plot, crop, definition),
        plot.watered,
      );

      if (watered) {
        crop.consecutiveDryDays = 0;
        const requiredDays = crop.requiredDaysOverride ?? definition.stages[crop.stageIndex].daysRequired;
        // Progress = elapsed time / time needed for one day in this stage
        const newProgress = elapsed / (this._clock.msPerGameDay * requiredDays);
        crop.stageProgress = previousProgress + newProgress;
        crop.plantedAtRealTime = now; // Reset for next tick

        // Advance stage when progress >= 1
        while (crop.stageProgress >= 1 && crop.stageIndex < definition.stages.length - 1) {
          crop.stageProgress -= 1;
          crop.stageIndex++;
          crop.daysInStage = Math.floor(crop.stageProgress);
          delete crop.requiredDaysOverride;
          this.setFruit(crop);

          this._bus.emit({
            type: 'CropStageAdvanced',
            x: plot.x,
            y: plot.y,
            cropId: crop.cropId,
            newStageIndex: crop.stageIndex,
          });
          advances++;

          // Re-initialize for next stage
          crop.plantedAtRealTime = now;
        }
      } else {
        // Reset real-time tracking when unwatered (growth pauses)
        crop.plantedAtRealTime = now;
        crop.consecutiveDryDays++;
        if (crop.consecutiveDryDays > definition.maxWitherDays) {
          this._wither(plot, crop, 'drought');
        }
      }
    }

    return advances;
  }

  public endDay(): void {
    // The calendar advances first so the loop knows the new season; nothing in the loop reads the day.
    const previousSeason = this._calendar.currentSeason;
    // What the ending day was worth belongs to its own season, so it is read before the calendar moves.
    const growthDays = this._weather?.growthDays ?? 1;
    this._calendar.advanceDay();
    const newSeason = this._calendar.currentSeason;
    const seasonChanged = newSeason !== previousSeason;

    for (const plot of this._grid.plots()) {
      const crop = plot.crop;
      const definition = crop && this._registry.get(crop.cropId);
      if (!crop || !definition) continue;
      this._processCrop(plot, crop, definition, seasonChanged, growthDays * this._cropRate(crop, definition, previousSeason));
    }

    for (const plot of this._grid.plots()) plot.watered = false;
    this._bus.emit({ type: 'DayEnded', day: this._calendar.currentDay, season: newSeason, seasonChanged });
  }

  private _processCrop(plot: Plot, crop: CropInstance, definition: CropDefinition, seasonChanged: boolean, growthDays: number): void {
    if (crop.withered) return;

    if (seasonChanged && !definition.seasons.includes(this._calendar.currentSeason)) {
      this._wither(plot, crop, 'season');
      return;
    }

    if (crop.stageIndex === definition.stages.length - 1) return;

    const watered = this._growthModifiers.reduce(
      (isWatered, modify) => modify(isWatered, plot, crop, definition),
      plot.watered,
    );

    if (watered) {
      crop.consecutiveDryDays = 0;
      this._grow(plot, crop, definition, growthDays);
    } else {
      crop.consecutiveDryDays++;
      if (crop.consecutiveDryDays > definition.maxWitherDays) this._wither(plot, crop, 'drought');
    }
  }

  /** The crop's own part of its growth rate: whether it likes the season, pests, and a growth fertilizer. */
  private _cropRate(crop: CropInstance, definition: CropDefinition, season: Season): number {
    const liked = definition.preferredSeasons?.includes(season) ?? true;
    return (liked ? 1 : this._offSeasonRate) * (crop.pestDays === undefined ? 1 : this._pestRate) * fertilizerGrowthRate(crop);
  }

  /** Adds `days` (a fraction, too) of growth; what is left over after a stage counts for the next one. */
  private _grow(plot: Plot, crop: CropInstance, definition: CropDefinition, days: number): void {
    crop.daysInStage = round(crop.daysInStage + days);
    while (crop.stageIndex < definition.stages.length - 1) {
      // A stage that needs no days still takes one, as it does at any other speed.
      const required = Math.max(1, crop.requiredDaysOverride ?? definition.stages[crop.stageIndex].daysRequired);
      if (crop.daysInStage < required) return;
      crop.stageIndex++;
      crop.daysInStage = crop.stageIndex === definition.stages.length - 1 ? 0 : round(crop.daysInStage - required);
      delete crop.requiredDaysOverride;
      this.setFruit(crop);
      this._bus.emit({
        type: 'CropStageAdvanced',
        x: plot.x,
        y: plot.y,
        cropId: crop.cropId,
        newStageIndex: crop.stageIndex,
      });
    }
  }

  private _wither(plot: Plot, crop: CropInstance, reason: 'drought' | 'season'): void {
    crop.withered = true;
    this._bus.emit({ type: 'CropWithered', x: plot.x, y: plot.y, cropId: crop.cropId, reason });
  }
}

function round(days: number): number {
  return Math.round(days * DAY_PRECISION) / DAY_PRECISION;
}
