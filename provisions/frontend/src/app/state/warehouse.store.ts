import { computed, Inject, Injectable, signal } from '@angular/core';
import { buildSeedOptions } from '@core/functions/seed-option.func';
import { HarvestValue } from '@farming/index';
import { DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { buildSupplyGroups, supplyTotal } from '@modules/inventory/inventory-item.func';
import {
  buildWarehouseGain,
  buildWarehouseItems,
  SellAllResult,
  SellRequest,
  SellResult,
  WarehouseBulkSale,
  WarehouseGain,
  WarehouseSale,
} from '@modules/warehouse/warehouse-item.func';
import { FARM } from './farm.token';
import { InventoryStore } from './inventory.store';
import { PlayerStore } from './player.store';

/**
 * What is in stock, derived from `InventoryStore`: the seeds to plant, the produce and the supplies bought in the shop, plus
 * the latest harvest. Produce sells here for denarii (silver), paid into `PlayerStore`.
 */
@Injectable()
export class WarehouseStore {
  private readonly _gain = signal<WarehouseGain | null>(null);
  private readonly _sale = signal<WarehouseSale | WarehouseBulkSale | null>(null);

  public readonly seeds = computed(() => buildSeedOptions(this._farm.registry, this._inventory));
  public readonly items = computed(() => buildWarehouseItems(this._farm.registry, this._inventory));
  /** All produce in stock. */
  public readonly count = computed(() => this.items().reduce((sum, item) => sum + item.count, 0));
  /** Fertilizer and pesticide in stock, one group per inventory tab. */
  public readonly supplies = computed(() => buildSupplyGroups((itemId) => this._inventory.count(itemId)));
  /** All fertilizer and pesticide in stock, for the Inventory button. */
  public readonly supplyCount = computed(() => supplyTotal(this.supplies()));
  /** What the latest harvest gave. */
  public readonly gain = this._gain.asReadonly();
  /** The latest sale that went through, of one item or of everything at once. */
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

  /**
   * Sells every line the player reviewed in one go, each at its price, or nothing at all. Lines of the same item add up.
   * Checks every line as `sell` does (in stock, a whole number of at least 1, no more than the stock) before it takes
   * anything; the first line that fails stops the sale. Sells what was asked, not what is in stock now: more stock than
   * that stays in the warehouse.
   */
  public sellAll(requests: readonly SellRequest[]): SellAllResult {
    if (requests.length === 0) return { ok: false, error: { code: 'empty' } };
    const items = new Map(this.items().map((item) => [item.itemId, item]));
    const wanted = new Map<string, number>();
    for (const { itemId, quantity } of requests) {
      const item = items.get(itemId);
      if (!item) return { ok: false, error: { code: 'unknown', itemId } };
      if (!Number.isInteger(quantity) || quantity < 1) return { ok: false, error: { code: 'quantity', itemId } };
      const total = (wanted.get(itemId) ?? 0) + quantity;
      if (total > item.count) return { ok: false, error: { code: 'stock', have: item.count, itemId } };
      wanted.set(itemId, total);
    }

    const lines = [...wanted].map(([itemId, quantity]) => {
      const item = items.get(itemId)!;
      return { itemId, label: item.label, quantity, earned: item.price * quantity };
    });
    const earned = lines.reduce((sum, line) => sum + line.earned, 0);
    lines.forEach(({ itemId, quantity }) => this._inventory.remove(itemId, quantity));
    this._player.earn('silver', earned);
    const sale: WarehouseBulkSale = { id: (this._sale()?.id ?? 0) + 1, lines, quantity: lines.reduce((sum, line) => sum + line.quantity, 0), earned };
    this._sale.set(sale);
    return { ok: true, sale };
  }
}
