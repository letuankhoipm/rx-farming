import { computed, Injectable, signal } from '@angular/core';
import {
  AQUA_STORE_CONFIG,
  AquaCartLine,
  AquaGood,
  AquaResult,
  AquaSellRow,
  AquaStoreInput,
  AquaTradeResult,
  buildGoods,
  buildSellRows,
  planCheckout,
  resolveCart,
  SeaResult,
  sellValue,
} from '@aquaculture/index';
import { AquacultureStore } from './aquaculture.store';
import { PlayerStore } from '../player/player.store';
import { SeaFarmStore } from './sea-farm.store';

type FarmResult = AquaResult | SeaResult;

/**
 * The Aqua Store, shared by every region of the water: one cart of juveniles, seed stock, supplies and the holding tank,
 * paid at once, and the sale of seafood and of goods not used. The goods live in the two farms of the water
 * (`SeaFarmStore` for Sea bay, `AquacultureStore` for Pond / Lake and Offshore); this store only puts them together.
 * The cart is not saved.
 */
@Injectable()
export class AquaShopStore {
  public readonly config = AQUA_STORE_CONFIG;

  private readonly _cart = signal<readonly AquaCartLine[]>([]);
  private readonly _input = computed<AquaStoreInput>(() => ({
    aquaConfig: this._aqua.config,
    aquaState: this._aqua.state(),
    seaConfig: this._sea.config,
    seaState: this._sea.state(),
    factory: this._sea.factory,
    level: this._player.unlockLevel(),
    store: this.config,
  }));

  public readonly cart = this._cart.asReadonly();
  private readonly _goods = computed(() => buildGoods(this._input()));
  public readonly rows = computed(() => resolveCart(this.goods(), this._cart()));
  public readonly total = computed(() => this.rows().reduce((sum, row) => sum + row.total, 0));
  public readonly count = computed(() => this.rows().reduce((sum, row) => sum + row.qty, 0));
  private readonly _sellRows = computed(() => buildSellRows(this._input()));
  /** Coins every piece of seafood would sell for now. */
  public readonly produceValue = computed(() => this.sellRows().filter((row) => row.produce).reduce((sum, row) => sum + this.sellValue(row, row.count), 0));

  public goods(): AquaGood[] {
    return this._goods();
  }

  public sellRows(): AquaSellRow[] {
    return this._sellRows();
  }

  constructor(
    private readonly _sea: SeaFarmStore,
    private readonly _aqua: AquacultureStore,
    private readonly _player: PlayerStore,
  ) {}

  public qtyInCart(key: string): number {
    return this._cart().find((line) => line.key === key)?.qty ?? 0;
  }

  /** Puts `qty` more packs of a good in the cart, up to its maximum; returns how many were really added. */
  public add(good: AquaGood, qty = 1): number {
    if (good.locked || !Number.isInteger(qty) || qty < 1) return 0;
    const have = this.qtyInCart(good.key);
    const next = Math.min(good.maxQty, have + qty);
    if (next <= have) return 0;
    this._setLine(good.key, next);
    return next - have;
  }

  /** Sets the packs of a line, within 0..its maximum; 0 takes it out of the cart. */
  public setQty(good: AquaGood, qty: number): void {
    this._setLine(good.key, Math.max(0, Math.min(good.maxQty, Math.floor(qty))));
  }

  public remove(key: string): void {
    this._setLine(key, 0);
  }

  public clear(): void {
    this._cart.set([]);
  }

  /** Buys the whole cart, or nothing: everything is checked first against the coins and the level of now. */
  public checkout(): AquaTradeResult {
    this._sea.tick();
    this._aqua.tick();
    const plan = planCheckout(this.goods(), this._cart(), this._player.state().silver);
    if (!plan.ok) return plan;
    // The plan checked every line against the same state and coins, so each purchase below goes through.
    for (const row of plan.rows) {
      if (!this._buy(row.good, row.qty).ok) return { ok: false, error: { code: 'failed' } };
    }
    this.clear();
    return { ok: true, count: plan.count, coins: plan.total };
  }

  /** Coins `qty` of a row sells for now; a lot sells whole. */
  public sellValue(row: AquaSellRow, qty: number): number {
    return sellValue(this._input(), row, qty);
  }

  /** Sells `qty` of a row (a lot sells whole). */
  public sell(row: AquaSellRow, qty: number): AquaTradeResult {
    const result = ((): FarmResult => {
      switch (row.kind) {
        case 'lot':
          return this._sea.sellLot(Number(row.refId));
        case 'catch':
          return this._aqua.sell(row.refId, qty);
        case 'seaItem':
          return this._sea.sellItem(row.refId, qty, this.config.sellBackRate);
        case 'seedStock':
          return this._aqua.sellSeedStock(row.refId, qty, this.config.sellBackRate);
      }
    })();
    if (!result.ok) return { ok: false, error: { code: result.error.code === 'quantity' ? 'quantity' : 'nothing' } };
    return { ok: true, count: row.whole ? row.count : qty, coins: result.earned };
  }

  /** Sells all the seafood: every lot of the holding tank and the catch of every region. */
  public sellAllProduce(): AquaTradeResult {
    const produce = this.sellRows().filter((row) => row.produce);
    if (produce.length === 0) return { ok: false, error: { code: 'nothing' } };
    let count = 0;
    let coins = 0;
    if (produce.some((row) => row.kind === 'lot')) {
      const result = this._sea.sellAll();
      if (result.ok) coins += result.earned;
    }
    for (const row of produce) {
      if (row.kind === 'lot') {
        count += row.count;
        continue;
      }
      const result = this._aqua.sell(row.refId, row.count);
      if (!result.ok) continue;
      count += row.count;
      coins += result.earned;
    }
    return { ok: true, count, coins };
  }

  private _buy(good: AquaGood, qty: number): FarmResult {
    switch (good.kind) {
      case 'seaJuvenile':
        return this._sea.buyJuveniles(good.refId, qty);
      case 'seedStock':
        return this._aqua.buySeedStock(good.refId, qty);
      case 'supply':
        return this._sea.buySupply(good.refId, qty);
      case 'tank':
        return this._sea.upgradeTank();
    }
  }

  private _setLine(key: string, qty: number): void {
    const lines = this._cart().filter((line) => line.key !== key);
    const at = this._cart().findIndex((line) => line.key === key);
    if (qty <= 0) return this._cart.set(lines);
    const next = [...lines];
    next.splice(at < 0 ? next.length : at, 0, { key, qty });
    this._cart.set(next);
  }
}
