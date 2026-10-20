import { EventBus } from '../events/planting-events';
import { PlotGrid } from '../model/plot-grid';
import { CropDefinition, CropInstance, GrowthModifier, Plot } from '../model/types';
import { Calendar } from '../ports/ports';
import { CropRegistry } from './crop-registry';

export interface GrowthServiceDeps {
  grid: PlotGrid;
  registry: CropRegistry;
  calendar: Calendar;
  bus: EventBus;
  /** Extension hook (§12): applied in order between "is watered" and "advance". */
  growthModifiers?: readonly GrowthModifier[];
}

/** Day rollover (§6.2). Growth never depends on real time or frame delta. */
export class GrowthService {
  private readonly _grid: PlotGrid;
  private readonly _registry: CropRegistry;
  private readonly _calendar: Calendar;
  private readonly _bus: EventBus;
  private readonly _growthModifiers: readonly GrowthModifier[];

  constructor(deps: GrowthServiceDeps) {
    this._grid = deps.grid;
    this._registry = deps.registry;
    this._calendar = deps.calendar;
    this._bus = deps.bus;
    this._growthModifiers = deps.growthModifiers ?? [];
  }

  public endDay(): void {
    // The calendar advances first so the loop knows the new season; nothing in the loop reads the day.
    const previousSeason = this._calendar.currentSeason;
    this._calendar.advanceDay();
    const newSeason = this._calendar.currentSeason;
    const seasonChanged = newSeason !== previousSeason;

    for (const plot of this._grid.plots) {
      const crop = plot.crop;
      const definition = crop && this._registry.get(crop.cropId);
      if (!crop || !definition) continue;
      this._processCrop(plot, crop, definition, seasonChanged);
    }

    for (const plot of this._grid.plots) plot.watered = false;
    this._bus.emit({ type: 'DayEnded', day: this._calendar.currentDay, season: newSeason, seasonChanged });
  }

  private _processCrop(plot: Plot, crop: CropInstance, definition: CropDefinition, seasonChanged: boolean): void {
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
      crop.daysInStage++;
      const required = crop.requiredDaysOverride ?? definition.stages[crop.stageIndex].daysRequired;
      if (crop.daysInStage >= required) {
        crop.stageIndex++;
        crop.daysInStage = 0;
        delete crop.requiredDaysOverride;
        this._bus.emit({
          type: 'CropStageAdvanced',
          x: plot.x,
          y: plot.y,
          cropId: crop.cropId,
          newStageIndex: crop.stageIndex,
        });
      }
    } else {
      crop.consecutiveDryDays++;
      if (crop.consecutiveDryDays > definition.maxWitherDays) this._wither(plot, crop, 'drought');
    }
  }

  private _wither(plot: Plot, crop: CropInstance, reason: 'drought' | 'season'): void {
    crop.withered = true;
    this._bus.emit({ type: 'CropWithered', x: plot.x, y: plot.y, cropId: crop.cropId, reason });
  }
}
