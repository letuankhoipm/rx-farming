import { SeedIcon, seedIcon } from '@core/functions/seed-icon.func';
import { seedLabel } from '@core/functions/seed-option.func';
import { CropRegistry, Inventory, PlantingEventOf } from '@farming/index';

/** One kind of produce in the warehouse. */
export interface WarehouseItem {
  itemId: string;
  label: string;
  count: number;
  /** The same picture the seed picker shows for the crop. */
  icon: SeedIcon;
}

/** What one harvest added. `id` is new for every harvest, so the same gain twice still shows twice. */
export interface WarehouseGain {
  id: number;
  label: string;
  quantity: number;
  icon: SeedIcon;
}

/** Produce in stock (count > 0) in registry order. Crops that give the same item (tomato, tomato plant) share one entry. */
export function buildWarehouseItems(registry: CropRegistry, inventory: Inventory): WarehouseItem[] {
  const items = new Map<string, WarehouseItem>();
  for (const crop of registry.all()) {
    const itemId = crop.harvestItemId;
    const count = inventory.count(itemId);
    if (count > 0 && !items.has(itemId)) items.set(itemId, { itemId, label: seedLabel(itemId), count, icon: seedIcon(crop) });
  }
  return [...items.values()];
}

export function buildWarehouseGain(
  id: number,
  { cropId, itemId, quantity }: Pick<PlantingEventOf<'CropHarvested'>, 'cropId' | 'itemId' | 'quantity'>,
  registry: CropRegistry,
): WarehouseGain | null {
  const crop = registry.get(cropId);
  return crop ? { id, label: seedLabel(itemId), quantity, icon: seedIcon(crop) } : null;
}
