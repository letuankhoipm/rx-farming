import { SeedIcon, seedIcon } from '@core/functions/seed-icon.func';
import { seedLabel } from '@core/functions/seed-option.func';
import { CropRegistry, HarvestValue, InMemoryInventory, Inventory } from '@farming/index';
import { sellPrice } from './sell-price.config';

/** One kind of produce in the warehouse. */
export interface WarehouseItem {
  itemId: string;
  label: string;
  count: number;
  /** The same picture the seed picker shows for the crop. */
  icon: SeedIcon;
  /** Denarii (silver) one unit sells for. */
  price: number;
}

export type WarehouseGainEntry = Pick<WarehouseItem, 'itemId' | 'label' | 'icon'> & { quantity: number };

/** What one harvest added, per item; empty when nothing was ripe. `id` is new for every harvest, so the same gain twice still shows twice. */
export interface WarehouseGain {
  id: number;
  entries: WarehouseGainEntry[];
}

/** A sale that went through. `id` is new for every sale, so the same sale twice still shows twice. */
export interface WarehouseSale {
  id: number;
  itemId: string;
  label: string;
  quantity: number;
  /** Denarii (silver) the player got. */
  earned: number;
}

/** What the player asks to sell. */
export interface SellRequest {
  itemId: string;
  quantity: number;
}

/** One kind of produce in the "sell all" review: the whole stock of it at its price. */
export interface SellAllLine extends WarehouseItem {
  /** `count * price`. */
  earned: number;
}

/** What selling the whole stock brings, shown for review before the player confirms. */
export interface SellAllQuote {
  lines: SellAllLine[];
  /** Units over all lines. */
  quantity: number;
  /** Denarii over all lines. */
  earned: number;
}

/** Everything the player reviewed, sold at once. `id` counts on from the single sales. */
export interface WarehouseBulkSale {
  id: number;
  lines: Pick<WarehouseSale, 'itemId' | 'label' | 'quantity' | 'earned'>[];
  quantity: number;
  earned: number;
}

export type SellError = { code: 'unknown' } | { code: 'quantity' } | { code: 'stock'; have: number };

/** A failed sale changes nothing. */
export type SellResult = { ok: true; sale: WarehouseSale } | { ok: false; error: SellError };

/** Which line stopped a bulk sale; `empty` when there was nothing to sell. */
export type SellAllError = { code: 'empty' } | (SellError & { itemId: string });

/** A failed bulk sale changes nothing: not one line is sold. */
export type SellAllResult = { ok: true; sale: WarehouseBulkSale } | { ok: false; error: SellAllError };

export function isBulkSale(sale: WarehouseSale | WarehouseBulkSale): sale is WarehouseBulkSale {
  return 'lines' in sale;
}

/** Produce in stock (count > 0) in registry order. Crops that give the same item (tomato, tomato plant) share one entry. */
export function buildWarehouseItems(registry: CropRegistry, inventory: Inventory): WarehouseItem[] {
  const items = new Map<string, WarehouseItem>();
  for (const crop of registry.all()) {
    const itemId = crop.harvestItemId;
    const count = inventory.count(itemId);
    if (count > 0 && !items.has(itemId)) items.set(itemId, { itemId, label: seedLabel(itemId), count, icon: seedIcon(crop), price: sellPrice(itemId) });
  }
  return [...items.values()];
}

/** Adds up the plots of one harvest per item, in registry order. */
export function buildWarehouseGain(id: number, harvested: readonly Pick<HarvestValue, 'itemId' | 'quantity'>[], registry: CropRegistry): WarehouseGain {
  const totals = new InMemoryInventory();
  harvested.forEach(({ itemId, quantity }) => totals.add(itemId, quantity));
  return { id, entries: buildWarehouseItems(registry, totals).map(({ itemId, label, icon, count }) => ({ itemId, label, icon, quantity: count })) };
}

/** The whole stock of every item, in list order, with what each line and the lot bring. */
export function buildSellAllQuote(items: readonly WarehouseItem[]): SellAllQuote {
  const lines = items.map((item) => ({ ...item, earned: item.count * item.price }));
  return {
    lines,
    quantity: lines.reduce((sum, line) => sum + line.count, 0),
    earned: lines.reduce((sum, line) => sum + line.earned, 0),
  };
}
