import { SeedIcon } from '@core/functions/seed-icon.func';

export type ShopTab = 'seeds' | 'land' | 'fertilizer' | 'pesticide';
export type SeedCategory = 'woody' | 'fruit' | 'herb' | 'flower';
export type ShopCurrency = 'silver' | 'gold';
export type ShopLanguage = 'en' | 'vi';

export interface Localized {
  en: string;
  vi: string;
}

/** One thing on sale, from any tab. Stock is unlimited, so there is no stock field. */
export interface ShopItem {
  /** `<tab>:<id>`: unique across tabs, the key of a cart line. */
  key: string;
  tab: ShopTab;
  id: string;
  name: Localized;
  latin?: string;
  price: number;
  currency: ShopCurrency;
  /** Inventory item id; `null` for land, which opens a block instead of filling the inventory. */
  itemId: string | null;
  /** Swatch colour of items without a picture. */
  color: string;
  icon?: SeedIcon;
  /** Fertilizer and pesticide: picture of the bag. */
  image?: string;
  /** Seeds only. */
  category?: SeedCategory;
  growDays?: number;
  /** Seeds only: level the player needs. */
  unlockLevel?: number;
  locked: boolean;
  /** Fertilizer and pesticide. */
  effect?: Localized;
  /** Fertilizer: days it works on a crop. One unit treats one crop. */
  durationDays?: number;
}

export interface CartLine {
  key: string;
  qty: number;
}

export interface ResolvedLine {
  item: ShopItem;
  qty: number;
  /** Price x qty, in the item's currency. */
  total: number;
}

export interface CartTotals {
  silver: number;
  gold: number;
}

export type CheckoutError =
  | { code: 'empty' }
  | { code: 'locked'; names: string[] }
  | { code: 'land'; left: number }
  | { code: 'short'; silver: number; gold: number };

export type CheckoutResult = { ok: true; totals: CartTotals; count: number } | { ok: false; error: CheckoutError };

/** What is kept between visits: purchases that are not in the farm save. Bought land is in the farm save. */
export interface ShopSaveData {
  version: 1;
  silver: number;
  gold: number;
  items: Record<string, number>;
  /** Player progress (RXF-015); older saves have none. */
  level?: number;
  xp?: number;
  /** The Sea bay farm (`SeaFarmState`, RXF-016); older saves have none. */
  sea?: unknown;
  /** The world map and aquaculture (`AquaState`, RXF-015); older saves have none. */
  world?: unknown;
  /** The livestock of the farm (`LivestockState`, RXF-018); older saves have none. */
  livestock?: unknown;
}
