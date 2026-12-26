import { PlantingConfig, PlantingConfigValues } from '../config/planting.config';
import { EventBus } from '../events/planting-events';
import { fertilizedYield } from '../fertilizer/fertilizer';
import { PlotGrid } from '../land/plot-grid';
import { ActionResult, CropInstance, fail, ok, Plot, YieldModifier } from '../model/types';
import { Calendar, GameClock, Inventory, PlayerStats, Rng, WeatherSource } from '../ports/ports';
import { bloomColorCount } from '../crops/visual-kind';
import { CropRegistry } from '../crops/crop-registry';
import { rollFruitSet } from '../crops/fruit-set';

export interface PlantingServiceDeps {
  grid: PlotGrid;
  registry: CropRegistry;
  inventory: Inventory;
  stats: PlayerStats;
  calendar: Calendar;
  clock: GameClock;
  rng: Rng;
  bus: EventBus;
  config?: PlantingConfigValues;
  /** Extension hook (§12): applied in order after the quantity is rolled. */
  yieldModifiers?: readonly YieldModifier[];
  /** Weather for a fruit set rolled at harvest (a ripe crop that has none yet). */
  weather?: WeatherSource;
}

export interface HarvestValue {
  itemId: string;
  quantity: number;
  xp: number;
}

/** Player actions. Every expected failure is returned as a result; nothing mutates until all checks pass. */
export class PlantingService {
  private readonly _grid: PlotGrid;
  private readonly _registry: CropRegistry;
  private readonly _inventory: Inventory;
  private readonly _stats: PlayerStats;
  private readonly _calendar: Calendar;
  private readonly _clock: GameClock;
  private readonly _rng: Rng;
  private readonly _bus: EventBus;
  private readonly _config: PlantingConfigValues;
  private readonly _yieldModifiers: readonly YieldModifier[];
  private readonly _weather?: WeatherSource;

  constructor(deps: PlantingServiceDeps) {
    this._grid = deps.grid;
    this._registry = deps.registry;
    this._inventory = deps.inventory;
    this._stats = deps.stats;
    this._calendar = deps.calendar;
    this._clock = deps.clock;
    this._rng = deps.rng;
    this._bus = deps.bus;
    this._config = deps.config ?? PlantingConfig;
    this._yieldModifiers = deps.yieldModifiers ?? [];
    this._weather = deps.weather;
  }

  public till(x: number, y: number): ActionResult {
    const plot = this._grid.get(x, y);
    if (!plot) return fail('OUT_OF_BOUNDS');
    if (plot.state !== 'untilled' || !this._grid.isTillable(x, y)) return fail('TILE_NOT_TILLABLE');
    if (!this._hasEnergy(this._config.tillEnergyCost)) return fail('INSUFFICIENT_ENERGY');

    this._stats.spendEnergy(this._config.tillEnergyCost);
    plot.state = 'tilled';
    this._bus.emit({ type: 'TileTilled', x, y });
    return ok();
  }

  /** `colorIndex` picks the bloom colour of a flower with several; left out (or out of range) it is rolled. */
  public plant(x: number, y: number, seedItemId: string, colorIndex?: number): ActionResult {
    const plot = this._grid.get(x, y);
    if (!plot) return fail('OUT_OF_BOUNDS');
    if (this._registry.findBySeed(seedItemId)?.ornamental) return this._plantOrnamental(plot, seedItemId);
    if (plot.state === 'untilled') return fail('TILE_NOT_TILLED');
    if (plot.state === 'planted') return fail('TILE_OCCUPIED');
    if (this._inventory.count(seedItemId) < 1) return fail('NO_SEED_IN_INVENTORY');

    const definition = this._registry.findBySeed(seedItemId);
    if (!definition) return fail('UNKNOWN_CROP');
    if (this._stats.farmingLevel < definition.requiredFarmingLevel) return fail('LEVEL_TOO_LOW');
    if (!definition.seasons.includes(this._calendar.currentSeason)) return fail('WRONG_SEASON');
    if (!this._hasEnergy(this._config.plantEnergyCost)) return fail('INSUFFICIENT_ENERGY');

    const colors = bloomColorCount(definition.visual);
    const color = colorIndex !== undefined && Number.isInteger(colorIndex) && colorIndex >= 0 && colorIndex < colors ? colorIndex : colors > 1 ? this._rng.int(0, colors - 1) : undefined;
    this._inventory.remove(seedItemId, 1);
    this._stats.spendEnergy(this._config.plantEnergyCost);
    plot.crop = {
      cropId: definition.id,
      stageIndex: 0,
      daysInStage: 0,
      consecutiveDryDays: 0,
      withered: false,
      plantedOnDay: this._calendar.currentDay,
      harvestsDone: 0,
      plantedAtRealTime: this._clock.now,
      stageProgress: 0,
      ...(color === undefined ? {} : { colorIndex: color }),
    };
    plot.state = 'planted';
    this._bus.emit({ type: 'CropPlanted', x, y, cropId: definition.id });
    return ok();
  }

  public harvest(x: number, y: number): ActionResult<HarvestValue> {
    const plot = this._grid.get(x, y);
    if (!plot) return fail('OUT_OF_BOUNDS');
    const crop = plot.crop;
    const definition = crop && this._registry.get(crop.cropId);
    if (plot.state !== 'planted' || !crop || !definition) return fail('NO_CROP');
    if (definition.ornamental) return fail('NOT_HARVESTABLE');
    // TODO(spec): a withered crop is reported as NOT_MATURE; the spec lists no dedicated reason.
    if (crop.withered || crop.stageIndex !== definition.stages.length - 1) return fail('NOT_MATURE');

    // The roll happens before the room check so the quantity is known; nothing else changes on failure.
    const fruitSet = definition.fruitSet;
    const rolled = fruitSet
      ? (crop.fruitCount ?? rollFruitSet(fruitSet, this._calendar.currentSeason, this._weather?.weather, this._rng)) * fruitSet.perFruit
      : this._rng.int(definition.yield.min, definition.yield.max);
    const quantity = fertilizedYield(
      this._yieldModifiers.reduce((q, modify) => modify(q, crop, definition), rolled),
      crop,
    );
    if (!this._inventory.canAdd(definition.harvestItemId, quantity)) return fail('INVENTORY_FULL');

    this._inventory.add(definition.harvestItemId, quantity);
    this._stats.addFarmingXp(definition.xpOnHarvest);

    crop.harvestsDone++;
    const exhausted = definition.regrow?.maxHarvests !== undefined && crop.harvestsDone >= definition.regrow.maxHarvests;
    if (definition.regrow && !exhausted) {
      this._resetForRegrow(crop, definition.stages.length - 2, definition.regrow.daysToRegrow);
    } else {
      this._removeCrop(plot);
    }
    // Emitted after the plot changed so subscribers (e.g. the renderer) read the post-harvest state.
    this._bus.emit({
      type: 'CropHarvested',
      x,
      y,
      cropId: crop.cropId,
      itemId: definition.harvestItemId,
      quantity,
      xp: definition.xpOnHarvest,
    });
    return ok({ itemId: definition.harvestItemId, quantity, xp: definition.xpOnHarvest });
  }

  /** Harvests every ripe plot, row-major, and returns what each gave. A plot whose yield does not fit is left as it is. */
  public harvestAll(): HarvestValue[] {
    const harvested: HarvestValue[] = [];
    for (const { x, y } of this._grid.plots()) {
      const result = this.harvest(x, y);
      if (result.ok) harvested.push(result.value);
    }
    return harvested;
  }

  public clearCrop(x: number, y: number): ActionResult {
    const plot = this._grid.get(x, y);
    if (!plot) return fail('OUT_OF_BOUNDS');
    if (!plot.crop?.withered) return fail('NO_CROP');
    return this.removeCrop(x, y);
  }

  /**
   * Moves an ornamental to an empty tile it may stand on. Free of energy; the plot it leaves goes back to the ground it
   * had (soil or grass). Moving it onto its own tile changes nothing.
   */
  public moveCrop(fromX: number, fromY: number, toX: number, toY: number): ActionResult {
    const from = this._grid.get(fromX, fromY);
    const to = this._grid.get(toX, toY);
    if (!from || !to) return fail('OUT_OF_BOUNDS');
    const crop = from.crop;
    if (from.state !== 'planted' || !crop) return fail('NO_CROP');
    if (!this._registry.get(crop.cropId)?.ornamental) return fail('NOT_MOVABLE');
    if (from === to) return ok();
    if (to.state === 'planted') return fail('TILE_OCCUPIED');
    if (!this._grid.isPlaceable(toX, toY)) return fail('TILE_NOT_PLACEABLE');

    const leftGrass = crop.onGrass === true;
    this._removeCrop(from);
    if (leftGrass) from.watered = false;
    this._settle(to, crop);
    this._bus.emit({ type: 'CropMoved', fromX, fromY, x: toX, y: toY, cropId: crop.cropId });
    return ok();
  }

  /** Clears the plot whatever state its crop is in; nothing is harvested. */
  public removeCrop(x: number, y: number): ActionResult {
    const plot = this._grid.get(x, y);
    if (!plot) return fail('OUT_OF_BOUNDS');
    if (plot.state !== 'planted' || !plot.crop) return fail('NO_CROP');
    if (!this._hasEnergy(this._config.clearEnergyCost)) return fail('INSUFFICIENT_ENERGY');

    const cropId = plot.crop.cropId;
    this._stats.spendEnergy(this._config.clearEnergyCost);
    this._removeCrop(plot);
    this._bus.emit({ type: 'CropCleared', x, y, cropId });
    return ok();
  }

  private _hasEnergy(cost: number): boolean {
    return this._stats.energy >= cost;
  }

  /** An ornamental goes in already grown, on soil or on grass, in any season; growth never touches it. */
  private _plantOrnamental(plot: Plot, seedItemId: string): ActionResult {
    const definition = this._registry.findBySeed(seedItemId)!;
    if (plot.state === 'planted') return fail('TILE_OCCUPIED');
    if (!this._grid.isPlaceable(plot.x, plot.y)) return fail('TILE_NOT_PLACEABLE');
    if (this._inventory.count(seedItemId) < 1) return fail('NO_SEED_IN_INVENTORY');
    if (this._stats.farmingLevel < definition.requiredFarmingLevel) return fail('LEVEL_TOO_LOW');
    if (!definition.seasons.includes(this._calendar.currentSeason)) return fail('WRONG_SEASON');
    if (!this._hasEnergy(this._config.plantEnergyCost)) return fail('INSUFFICIENT_ENERGY');

    this._inventory.remove(seedItemId, 1);
    this._stats.spendEnergy(this._config.plantEnergyCost);
    this._settle(plot, {
      cropId: definition.id,
      stageIndex: definition.stages.length - 1,
      daysInStage: 0,
      consecutiveDryDays: 0,
      withered: false,
      plantedOnDay: this._calendar.currentDay,
      harvestsDone: 0,
      plantedAtRealTime: this._clock.now,
      stageProgress: 0,
    });
    this._bus.emit({ type: 'CropPlanted', x: plot.x, y: plot.y, cropId: definition.id });
    return ok();
  }

  /** Puts an ornamental on a free plot, remembering whether it stands on grass. */
  private _settle(plot: Plot, crop: CropInstance): void {
    if (plot.state === 'untilled') crop.onGrass = true;
    else delete crop.onGrass;
    plot.crop = crop;
    plot.state = 'planted';
  }

  private _removeCrop(plot: Plot): void {
    plot.state = plot.crop?.onGrass ? 'untilled' : 'tilled';
    plot.crop = null;
  }

  private _resetForRegrow(crop: CropInstance, stageIndex: number, daysToRegrow: number): void {
    crop.stageIndex = stageIndex;
    crop.daysInStage = 0;
    crop.consecutiveDryDays = 0;
    crop.requiredDaysOverride = daysToRegrow;
    delete crop.fruitCount;
    delete crop.pestDays;
    crop.stageProgress = 0;
    crop.plantedAtRealTime = this._clock.now;
  }
}
