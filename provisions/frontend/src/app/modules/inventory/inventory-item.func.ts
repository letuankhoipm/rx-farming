import { FertilizerEffect, isFertilizerEffect } from '@farming/index';
import { Localized } from '@interfaces/shop.types';
import { fertilizerItemId, pesticideItemId, SHOP_CATALOG, ShopCatalog } from '@modules/shop/shop-catalog.func';

/** The tabs of the inventory: the same supply tabs as the shop. */
export type SupplyTab = 'fertilizer' | 'pesticide';

export const SUPPLY_TABS: readonly SupplyTab[] = ['fertilizer', 'pesticide'];

/** One kind of fertilizer or pesticide the player owns. */
export interface SupplyItem {
  /** Inventory item id, as the shop fills it (`fertilizer_<id>`, `pesticide_<id>`). */
  itemId: string;
  tab: SupplyTab;
  name: Localized;
  /** Units in stock: one bag each. */
  count: number;
  /** Picture of the bag; it is also the pointer while the item is in hand. */
  image?: string;
  /** Swatch colour when there is no picture. */
  color: string;
  effect: Localized;
  /** Fertilizer: days it works on a crop. A pesticide acts at once and has none. One unit treats one crop. */
  durationDays?: number;
}

export interface SupplyGroup {
  id: SupplyTab;
  items: SupplyItem[];
}

/**
 * Both tabs, always in the same order, each with the items in stock (count > 0) in catalogue order. A tab with nothing in
 * stock is still there, empty, so the dialog keeps its shape.
 */
export function buildSupplyGroups(count: (itemId: string) => number, catalog: ShopCatalog = SHOP_CATALOG): SupplyGroup[] {
  const sources: Record<SupplyTab, { entries: ShopCatalog['fertilizers']; itemId: (id: string) => string }> = {
    fertilizer: { entries: catalog.fertilizers, itemId: fertilizerItemId },
    pesticide: { entries: catalog.pesticides, itemId: pesticideItemId },
  };
  return SUPPLY_TABS.map((tab) => {
    const { entries, itemId } = sources[tab];
    const items = entries.flatMap((entry): SupplyItem[] => {
      const id = itemId(entry.id);
      const n = count(id);
      if (n <= 0) return [];
      const { name, image, color, effect, durationDays } = entry;
      return [{ itemId: id, tab, name, count: n, image, color, effect, durationDays }];
    });
    return { id: tab, items };
  });
}

/** Units of every supply in stock. */
export function supplyTotal(groups: readonly SupplyGroup[]): number {
  return groups.reduce((sum, group) => sum + group.items.reduce((n, item) => n + item.count, 0), 0);
}

/**
 * What a fertilizer of the shop does to a crop, read from its catalogue entry: `speed` speeds up growth, `yield` raises
 * the harvest, by `rate` for `durationDays`. `null` for anything else (a pesticide, an unknown item, an entry without a
 * usable rate or duration), so a new fertilizer needs a catalogue entry only.
 */
export function fertilizerEffect(itemId: string, catalog: ShopCatalog = SHOP_CATALOG): FertilizerEffect | null {
  const entry = catalog.fertilizers.find((candidate) => fertilizerItemId(candidate.id) === itemId);
  const kind: FertilizerEffect['kind'] | null = entry?.kind === 'speed' ? 'growth' : entry?.kind === 'yield' ? 'yield' : null;
  if (!entry || !kind) return null;
  const effect = { kind, rate: entry.rate, days: entry.durationDays };
  return isFertilizerEffect(effect) ? effect : null;
}
