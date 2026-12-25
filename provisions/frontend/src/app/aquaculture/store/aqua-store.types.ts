import { LocalText } from '../model/aquaculture.types';
import { GearEffect, SupplyKind } from '../sea-farm/model/sea-farm.types';

/** Tabs of goods to buy; `sell` is the tab of what the player sells. */
export type AquaStoreTab = 'juveniles' | 'feed' | 'medicine' | 'equipment' | 'upgrades';
export type AquaStoreView = AquaStoreTab | 'sell';

/**
 * Where a good comes from: juveniles of a Sea bay species (`SeaFarmState`), seed stock of a Pond / Offshore species
 * (`AquaState`), a Sea bay supply, or the next holding tank.
 */
export type AquaGoodKind = 'seaJuvenile' | 'seedStock' | 'supply' | 'tank';

/** Why a good cannot be bought: the player level, every region that keeps it is locked, or the tank is at its largest. */
export type AquaLock = { reason: 'level'; level: number } | { reason: 'region'; regions: string[] } | { reason: 'max' };

/** What a card says under the name, beyond the price. */
export type AquaGoodDetail =
  | { kind: 'juvenile'; pack: number; growthMinutes: number; sellPrice: number }
  | { kind: 'seedStock'; growthMinutes: number; sellPrice: number }
  | { kind: 'feed'; pack: number; eatenBy: LocalText[] }
  | { kind: 'medicine'; pack: number; heal: number }
  | { kind: 'equipment'; effect: GearEffect }
  | { kind: 'tank'; from: number; to: number; freshnessLoss: number };

/** One good of the Aqua Store. Prices are in coins (the silver of the HUD), per pack. */
export interface AquaGood {
  /** Unique across the store: `sea:<speciesId>`, `seed:<speciesId>`, `supply:<supplyId>`, `tank`. */
  key: string;
  kind: AquaGoodKind;
  tab: AquaStoreTab;
  /** The species, supply or tank level it buys. */
  refId: string;
  name: LocalText;
  /** Regions (ids of `aquaculture.config.ts`) where it is used. */
  regions: string[];
  price: number;
  color: string;
  /** Sea bay species drawn on the card; null for the others. */
  speciesId: string | null;
  supplyKind: SupplyKind | null;
  /** Units owned now (juveniles, seed stock, supply units); 0 for the tank. */
  owned: number;
  locked: AquaLock | null;
  /** Most packs one line of the cart may hold. */
  maxQty: number;
  detail: AquaGoodDetail;
}

export interface AquaCartLine {
  key: string;
  qty: number;
}

export interface AquaCartRow {
  good: AquaGood;
  qty: number;
  total: number;
}

/** What the player can sell: a lot of the holding tank, the catch of a region, or goods bought and not used. */
export type AquaSellKind = 'lot' | 'catch' | 'seaItem' | 'seedStock';

export interface AquaSellRow {
  /** `lot:<id>`, `catch:<speciesId>`, `item:<inventory key>`, `seed:<speciesId>`. */
  key: string;
  kind: AquaSellKind;
  /** The lot id, species id or inventory key the sale goes to. */
  refId: string;
  name: LocalText;
  regionId: string;
  count: number;
  /** Seafood (lots and catch) is produce; the rest goes back to the store at its sell-back rate. */
  produce: boolean;
  /** A lot sells whole. */
  whole: boolean;
  /** Grade name and freshness of a lot. */
  grade: LocalText | null;
  freshness: number | null;
  color: string;
  speciesId: string | null;
}

export type AquaTradeError =
  | { code: 'empty' }
  | { code: 'locked'; names: LocalText[] }
  | { code: 'coins'; need: number }
  | { code: 'quantity' }
  | { code: 'nothing' }
  | { code: 'failed' };

export type AquaCheckoutPlan = { ok: true; rows: AquaCartRow[]; total: number; count: number } | { ok: false; error: AquaTradeError };

/** What a purchase or a sale did: goods bought or units sold, and the coins it took or gave. */
export type AquaTradeResult = { ok: true; count: number; coins: number } | { ok: false; error: AquaTradeError };
