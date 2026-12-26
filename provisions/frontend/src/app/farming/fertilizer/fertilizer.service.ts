import { EventBus } from '../events/planting-events';
import { PlotGrid } from '../land/plot-grid';
import { ActionResult, CropDefinition, fail, FertilizerEffect, isOrnamentalCrop, ok } from '../model/types';
import { Inventory } from '../ports/ports';
import { isFertilizerEffect } from './fertilizer';

export interface FertilizerServiceDeps {
  grid: PlotGrid;
  inventory: Inventory;
  bus: EventBus;
  /** Ornamentals take no fertilizer; without it every crop can. */
  registry?: { get(cropId: string): CropDefinition | undefined };
}

/**
 * Fertilizer on the crops. One unit goes on one crop and works for the days of its effect: a growth fertilizer speeds up
 * the growth of each of those days (`GrowthService`), a yield fertilizer raises a harvest made while it works
 * (`PlantingService`). It counts down at each day end and then wears off. A crop holds one fertilizer at a time.
 */
export class FertilizerService {
  private readonly _grid: PlotGrid;
  private readonly _inventory: Inventory;
  private readonly _bus: EventBus;
  private readonly _registry: FertilizerServiceDeps['registry'];

  constructor(deps: FertilizerServiceDeps) {
    this._grid = deps.grid;
    this._inventory = deps.inventory;
    this._bus = deps.bus;
    this._registry = deps.registry;
    // Growth reads the fertilizer before `DayEnded`, so the day it wears off still counts.
    deps.bus.on('DayEnded', () => this._countDown());
  }

  /**
   * Player action: puts one unit of `itemId` on one crop. Which items are fertilizers, and what they do, is the caller's
   * to know (the shop catalogue); this takes the effect as given. Checks the crop, then the effect, then the stock, so a
   * refused click uses nothing. A growth fertilizer is refused on a crop that no longer grows (ripe).
   */
  public apply(x: number, y: number, itemId: string, effect: FertilizerEffect): ActionResult {
    const plot = this._grid.get(x, y);
    if (!plot) return fail('OUT_OF_BOUNDS');
    const crop = plot.crop;
    if (!crop || crop.withered) return fail('NO_CROP');
    if (isOrnamentalCrop(this._registry, crop)) return fail('NOT_FERTILIZABLE');
    if (crop.fertilizer) return fail('ALREADY_FERTILIZED');
    if (!isFertilizerEffect(effect)) return fail('NOT_FERTILIZABLE');
    const definition = this._registry?.get(crop.cropId);
    if (effect.kind === 'growth' && definition && crop.stageIndex >= definition.stages.length - 1) return fail('NOT_FERTILIZABLE');
    if (this._inventory.count(itemId) < 1) return fail('NO_ITEM_IN_INVENTORY');

    this._inventory.remove(itemId, 1);
    crop.fertilizer = { itemId, kind: effect.kind, rate: effect.rate, daysLeft: effect.days };
    this._bus.emit({ type: 'CropFertilized', x, y, cropId: crop.cropId, itemId });
    return ok();
  }

  private _countDown(): void {
    for (const plot of this._grid.plots()) {
      const fertilizer = plot.crop?.fertilizer;
      if (!fertilizer || --fertilizer.daysLeft > 0) continue;
      delete plot.crop!.fertilizer;
      this._bus.emit({ type: 'FertilizerWornOff', x: plot.x, y: plot.y, cropId: plot.crop!.cropId, itemId: fertilizer.itemId });
    }
  }
}
