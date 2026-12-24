import { computed, Inject, Injectable, signal } from '@angular/core';
import { buildSeedOptions } from '@core/functions/seed-option.func';
import { HarvestValue } from '@farming/index';
import { DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { buildWarehouseGain, buildWarehouseItems, SellResult, WarehouseGain, WarehouseSale } from '@modules/warehouse/warehouse-item.func';
import { FARM } from './farm.token';
import { InventoryStore } from './inventory.store';
import { PlayerStore } from './player.store';

/**
 * What is in stock, derived from `InventoryStore`: the seeds to plant and the produce, plus the latest harvest. Produce
 * sells here for denarii (silver), paid into `PlayerStore`.
 */
@Injectable()
export class WarehouseStore {
  private readonly _gain = signal<WarehouseGain | null>(null);
  private readonly _sale = signal<WarehouseSale | null>(null);

  public readonly seeds = computed(() => buildSeedOptions(this._farm.registry, this._inventory));
  public readonly items = computed(() => buildWarehouseItems(this._farm.registry, this._inventory));
  /** All produce in stock. */
  public readonly count = computed(() => this.items().reduce((sum, item) => sum + item.count, 0));
  /** What the latest harvest gave. */
  public readonly gain = this._gain.asReadonly();
  /** The latest sale that went through. */
  public readonly sale = this._sale.asReadonly();
  /** Denarii in the purse. */
  public readonly silver = computed(() => this._player.state().silver);

  constructor(
    @Inject(FARM) private readonly _farm: DemoFarm,
    private readonly _inventory: InventoryStore,
    private readonly _player: PlayerStore,
  ) {}

  /** The harvest already added the items to the inventory; this only announces them. */
  public showGain(harvested: readonly HarvestValue[]): void {
    this._gain.update((last) => buildWarehouseGain((last?.id ?? 0) + 1, harvested, this._farm.registry));
  }

  /**
   * Sells `quantity` units of one kind of produce for its price each. Checks, in order: it is produce in stock, the
   * quantity is a whole number of at least 1, there is that much. Only then does it take the items and pay.
   */
  public sell(itemId: string, quantity: number): SellResult {
    const item = this.items().find((entry) => entry.itemId === itemId);
    if (!item) return { ok: false, error: { code: 'unknown' } };
    if (!Number.isInteger(quantity) || quantity < 1) return { ok: false, error: { code: 'quantity' } };
    if (quantity > item.count) return { ok: false, error: { code: 'stock', have: item.count } };

    const earned = item.price * quantity;
    this._inventory.remove(itemId, quantity);
    this._player.earn('silver', earned);
    const sale: WarehouseSale = { id: (this._sale()?.id ?? 0) + 1, itemId, label: item.label, quantity, earned };
    this._sale.set(sale);
    return { ok: true, sale };
  }
}
