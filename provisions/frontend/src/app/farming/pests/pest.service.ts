import { PestConfig, PestConfigValues } from '../config/pest.config';
import { SeasonConfig, SeasonConfigValues } from '../config/season.config';
import { EventBus } from '../events/planting-events';
import { PlotGrid } from '../land/plot-grid';
import { ActionResult, CropDefinition, fail, isOrnamentalCrop, ok, Plot, Season } from '../model/types';
import { Inventory, PlayerStats, Rng } from '../ports/ports';
import { chance } from '../logic/chance';

export interface PestServiceDeps {
  grid: PlotGrid;
  stats: PlayerStats;
  rng: Rng;
  bus: EventBus;
  config?: PestConfigValues;
  seasons?: SeasonConfigValues;
  /** Pests never settle on ornamentals; without it every crop can get them. */
  registry?: { get(cropId: string): CropDefinition | undefined };
  /** Where `spray` takes the pesticide from; without it nothing can be sprayed. */
  inventory?: Inventory;
}

/**
 * Pests on the crops. Each new day they may settle on a living crop, as often as the season allows, and they get one
 * day older on those that have them. An infested crop grows more slowly (`GrowthService`) and withers when nobody picks
 * them off in time (by hand, for energy, or with a pesticide, one unit per crop). In a season with `pestRate` 0 there
 * are none.
 */
export class PestService {
  private readonly _grid: PlotGrid;
  private readonly _stats: PlayerStats;
  private readonly _rng: Rng;
  private readonly _bus: EventBus;
  private readonly _config: PestConfigValues;
  private readonly _seasons: SeasonConfigValues;
  private readonly _registry: PestServiceDeps['registry'];
  private readonly _inventory: Inventory | undefined;

  constructor(deps: PestServiceDeps) {
    this._grid = deps.grid;
    this._stats = deps.stats;
    this._rng = deps.rng;
    this._bus = deps.bus;
    this._config = deps.config ?? PestConfig;
    this._seasons = deps.seasons ?? SeasonConfig;
    this._registry = deps.registry;
    this._inventory = deps.inventory;
    deps.bus.on('DayEnded', ({ season }) => this._startDay(season));
  }

  /** Player action: picks the pests off one crop. */
  public remove(x: number, y: number): ActionResult {
    const plot = this._grid.get(x, y);
    if (!plot) return fail('OUT_OF_BOUNDS');
    if (!plot.crop || plot.crop.withered) return fail('NO_CROP');
    if (plot.crop.pestDays === undefined) return fail('NO_PESTS');
    if (this._stats.energy < this._config.removeEnergyCost) return fail('INSUFFICIENT_ENERGY');
    this._stats.spendEnergy(this._config.removeEnergyCost);
    this._leave(plot);
    return ok();
  }

  /**
   * Player action: sprays one unit of a pesticide on one infested crop, which kills its pests. Costs no energy. Which
   * items are pesticides is the caller's to know (the shop names them); this only takes one unit of `itemId`. Checks the
   * crop before the stock, so a click on a crop without pests uses nothing.
   */
  public spray(x: number, y: number, itemId: string): ActionResult {
    const plot = this._grid.get(x, y);
    if (!plot) return fail('OUT_OF_BOUNDS');
    if (!plot.crop || plot.crop.withered) return fail('NO_CROP');
    if (plot.crop.pestDays === undefined) return fail('NO_PESTS');
    if (!this._inventory || this._inventory.count(itemId) < 1) return fail('NO_ITEM_IN_INVENTORY');
    this._inventory.remove(itemId, 1);
    this._leave(plot);
    return ok();
  }

  private _startDay(season: Season): void {
    const rate = this._seasons.seasons[season].pestRate;
    for (const plot of this._grid.plots()) {
      const crop = plot.crop;
      if (!crop || crop.withered || isOrnamentalCrop(this._registry, crop)) continue;
      const at = { x: plot.x, y: plot.y, cropId: crop.cropId };
      if (crop.pestDays === undefined) {
        if (!chance(this._rng, this._config.spawnChance * rate)) continue;
        crop.pestDays = 0;
        this._bus.emit({ type: 'PestsAppeared', ...at });
      } else if (rate === 0) {
        this._leave(plot);
      } else if (++crop.pestDays > this._config.daysToWither) {
        crop.withered = true;
        delete crop.pestDays;
        this._bus.emit({ type: 'CropWithered', ...at, reason: 'pest' });
      }
    }
  }

  private _leave(plot: Plot): void {
    delete plot.crop!.pestDays;
    this._bus.emit({ type: 'PestsRemoved', x: plot.x, y: plot.y, cropId: plot.crop!.cropId });
  }
}
