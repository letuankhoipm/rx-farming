import { SeedIcon } from '@core/functions/seed-icon.func';

export type ShopTab = 'seeds' | 'soil' | 'fertilizer' | 'pesticide';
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
  /** Soil ids the plant likes, best first. */
  soils?: string[];
  /** Seeds only: level the player needs. */
  unlockLevel?: number;
  locked: boolean;
  /** Soil only: 1..5. */
  water?: number;
  fertility?: number;
  /** Soil only: plant categories it suits. */
  groups?: SeedCategory[];
  /** Fertilizer and pesticide. */
  effect?: Localized;
  durationDays?: number;
  uses?: number;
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

/** What is kept between visits: purchases that are not in the farm save. */
export interface ShopSaveData {
  version: 1;
  silver: number;
  gold: number;
  items: Record<string, number>;
  /** Block id -> soil id it was bought as. */
  blockSoils: Record<string, string>;
}
