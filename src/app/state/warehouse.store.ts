import { computed, Inject, Injectable, signal } from '@angular/core';
import { buildSeedOptions } from '@core/functions/seed-option.func';
import { HarvestValue } from '@farming/index';
import { DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { buildWarehouseGain, buildWarehouseItems, WarehouseGain } from '@modules/warehouse/warehouse-item.func';
import { FARM } from './farm.token';
import { InventoryStore } from './inventory.store';

/** What is in stock, derived from `InventoryStore`: the seeds to plant and the produce, plus the latest harvest. */
@Injectable()
export class WarehouseStore {
  private readonly _gain = signal<WarehouseGain | null>(null);

  public readonly seeds = computed(() => buildSeedOptions(this._farm.registry, this._inventory));
  public readonly items = computed(() => buildWarehouseItems(this._farm.registry, this._inventory));
  /** All produce in stock. */
  public readonly count = computed(() => this.items().reduce((sum, item) => sum + item.count, 0));
  /** What the latest harvest gave. */
  public readonly gain = this._gain.asReadonly();

  constructor(
    @Inject(FARM) private readonly _farm: DemoFarm,
    private readonly _inventory: InventoryStore,
  ) {}

  /** The harvest already added the items to the inventory; this only announces them. */
  public showGain(harvested: readonly HarvestValue[]): void {
    this._gain.update((last) => buildWarehouseGain((last?.id ?? 0) + 1, harvested, this._farm.registry));
  }
}
