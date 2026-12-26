import { StormConfig, StormConfigValues } from '../config/weather.config';
import { EventBus } from '../events/planting-events';
import { PlotGrid } from '../land/plot-grid';
import { ActionResult, CropDefinition, fail, isOrnamentalCrop, ok } from '../model/types';
import { PlayerStats } from '../ports/ports';

export interface StormCoverServiceDeps {
  grid: PlotGrid;
  stats: PlayerStats;
  bus: EventBus;
  /** `EnvironmentService` provides it. */
  forecast: { readonly stormComing: boolean };
  config?: Pick<StormConfigValues, 'coverEnergyCost'>;
  /** Storms spare ornamentals, so they need no net; without it every crop counts. */
  registry?: { get(cropId: string): CropDefinition | undefined };
}

/** Nets over the crops for the storm that is forecast for tomorrow. They come off by themselves when it is over. */
export class StormCoverService {
  private readonly _grid: PlotGrid;
  private readonly _stats: PlayerStats;
  private readonly _bus: EventBus;
  private readonly _forecast: { readonly stormComing: boolean };
  private readonly _cost: number;
  private readonly _registry: StormCoverServiceDeps['registry'];

  constructor(deps: StormCoverServiceDeps) {
    this._grid = deps.grid;
    this._stats = deps.stats;
    this._bus = deps.bus;
    this._forecast = deps.forecast;
    this._cost = (deps.config ?? StormConfig).coverEnergyCost;
    this._registry = deps.registry;
    deps.bus.on('StormEnded', () => this._uncoverAll());
  }

  /** Living crops without a net. */
  public get uncoveredCount(): number {
    return this._uncovered().length;
  }

  /** Player action: covers the living crops, row-major, as far as the energy goes; returns how many. */
  public coverAll(): ActionResult<number> {
    if (!this._forecast.stormComing) return fail('NO_STORM_COMING');
    const plots = this._uncovered();
    if (plots.length === 0) return fail('NO_CROP');
    if (this._stats.energy < this._cost) return fail('INSUFFICIENT_ENERGY');
    let covered = 0;
    for (const plot of plots) {
      if (this._stats.energy < this._cost) break;
      this._stats.spendEnergy(this._cost);
      plot.crop!.covered = true;
      covered++;
      this._bus.emit({ type: 'CropCovered', x: plot.x, y: plot.y, cropId: plot.crop!.cropId });
    }
    return ok(covered);
  }

  private _uncovered() {
    return this._grid.plotsWhere(({ crop }) => crop !== null && !crop.withered && !crop.covered && !isOrnamentalCrop(this._registry, crop));
  }

  private _uncoverAll(): void {
    for (const { x, y, crop } of this._grid.plots()) {
      if (!crop?.covered) continue;
      delete crop.covered;
      this._bus.emit({ type: 'CropUncovered', x, y, cropId: crop.cropId });
    }
  }
}
