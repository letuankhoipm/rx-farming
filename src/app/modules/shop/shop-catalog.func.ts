import { seedGroupOf } from '@core/functions/seed-group.func';
import { seedIcon } from '@core/functions/seed-icon.func';
import { seedLabel } from '@core/functions/seed-option.func';
import { CropRegistry } from '@farming/index';
import catalogData from './shop-catalog.json';
import { CartLine, CartTotals, Localized, ResolvedLine, SeedCategory, ShopItem, ShopLanguage, ShopTab } from '@interfaces/shop.types';

interface SeedEntry {
  latin?: string;
  vi?: string;
  price?: number;
  category?: SeedCategory;
  soils?: string[];
  unlockLevel?: number;
}

interface SupplyEntry {
  id: string;
  name: Localized;
  effect: Localized;
  durationDays: number;
  uses: number;
  price: number;
  color: string;
  /** Picture of the bag, shown instead of the swatch. */
  image?: string;
}

interface SoilEntry {
  id: string;
  name: Localized;
  region: Localized;
  water: number;
  fertility: number;
  groups: SeedCategory[];
  price: number;
  color: string;
}

export interface ShopCatalog {
  seeds: Record<string, SeedEntry>;
  soils: SoilEntry[];
  fertilizers: SupplyEntry[];
  pesticides: SupplyEntry[];
}

export const SHOP_CATALOG = catalogData as unknown as ShopCatalog;

/** A crop that has no catalogue entry is still on sale, at this price. */
export const DEFAULT_SEED_PRICE = 50;
/** Most of one item in the cart: a sanity cap, since stock is unlimited. */
export const MAX_LINE_QTY = 999;

export const TAB_ORDER: readonly ShopTab[] = ['seeds', 'soil', 'fertilizer', 'pesticide'];
export const SEED_CATEGORIES: readonly SeedCategory[] = ['woody', 'fruit', 'herb', 'flower'];

const CATEGORY_OF_GROUP = { tree: 'woody', vine: 'fruit', plant: 'herb', decor: 'woody' } as const;

export const fertilizerItemId = (id: string): string => `fertilizer_${id}`;
export const pesticideItemId = (id: string): string => `pesticide_${id}`;

/** Days a crop takes from seed to ripe: the watered days of every stage. */
export function growDaysOf(stages: readonly { daysRequired: number }[]): number {
  return stages.reduce((sum, stage) => sum + stage.daysRequired, 0);
}

/** Every item of every tab, in tab order. Seeds follow the registry, so a new crop is on sale with no code change. */
export function buildShopItems(registry: CropRegistry, level: number, catalog: ShopCatalog = SHOP_CATALOG): ShopItem[] {
  const seeds = registry.all().map((crop): ShopItem => {
    const entry = catalog.seeds[crop.id] ?? {};
    const unlockLevel = entry.unlockLevel ?? (crop.requiredFarmingLevel > 1 ? crop.requiredFarmingLevel : undefined);
    const en = seedLabel(crop.displayName);
    return {
      key: `seeds:${crop.id}`,
      tab: 'seeds',
      id: crop.id,
      name: { en, vi: entry.vi ?? en },
      latin: entry.latin,
      price: entry.price ?? DEFAULT_SEED_PRICE,
      currency: 'silver',
      itemId: crop.seedItemId,
      color: '#5cb85a',
      icon: seedIcon(crop),
      category: entry.category ?? CATEGORY_OF_GROUP[seedGroupOf(crop)],
      growDays: growDaysOf(crop.stages),
      soils: entry.soils ?? [],
      unlockLevel,
      locked: unlockLevel !== undefined && level < unlockLevel,
    };
  });
  const soils = catalog.soils.map(
    (soil): ShopItem => ({
      key: `soil:${soil.id}`,
      tab: 'soil',
      id: soil.id,
      name: soil.name,
      latin: soil.region.en,
      price: soil.price,
      currency: 'gold',
      itemId: null,
      color: soil.color,
      locked: false,
      water: soil.water,
      fertility: soil.fertility,
      groups: soil.groups,
    }),
  );
  const supply = (tab: ShopTab, entries: SupplyEntry[], itemId: (id: string) => string): ShopItem[] =>
    entries.map((entry) => ({
      key: `${tab}:${entry.id}`,
      tab,
      id: entry.id,
      name: entry.name,
      price: entry.price,
      currency: 'silver',
      itemId: itemId(entry.id),
      color: entry.color,
      locked: false,
      effect: entry.effect,
      durationDays: entry.durationDays,
      uses: entry.uses,
      image: entry.image,
    }));
  return [...seeds, ...soils, ...supply('fertilizer', catalog.fertilizers, fertilizerItemId), ...supply('pesticide', catalog.pesticides, pesticideItemId)];
}

export const textOf = (text: Localized, language: ShopLanguage): string => text[language] || text.en;

/** Case- and accent-blind match of a search text against the names and Latin name of an item. */
export function matchesSearch(item: ShopItem, query: string): boolean {
  const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();
  const needle = fold(query.trim());
  if (!needle) return true;
  return [item.name.en, item.name.vi, item.latin ?? ''].some((s) => fold(s).includes(needle));
}

/** Lines of the cart joined with their items; a line whose item is gone is dropped. */
export function resolveCart(cart: readonly CartLine[], items: readonly ShopItem[]): ResolvedLine[] {
  const byKey = new Map(items.map((item) => [item.key, item]));
  return cart.flatMap((line) => {
    const item = byKey.get(line.key);
    return item ? [{ item, qty: line.qty, total: item.price * line.qty }] : [];
  });
}

export function cartTotals(lines: readonly ResolvedLine[]): CartTotals {
  const totals: CartTotals = { silver: 0, gold: 0 };
  for (const line of lines) totals[line.item.currency] += line.total;
  return totals;
}
