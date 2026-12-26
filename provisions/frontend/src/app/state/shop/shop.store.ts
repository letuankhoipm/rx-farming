import { computed, Inject, Injectable, signal } from '@angular/core';
import { MAX_LINE_QTY, buildShopItems, cartTotals, resolveCart } from '@state/shop/shop-catalog.func';
import { CartLine, CartTotals, CheckoutResult, ShopItem, ShopSaveData } from '@state/shop/shop.types';
import { DemoFarm } from '@state/farm/demo-farm';
import { FARM } from '../farm/farm.token';
import { InventoryStore } from '../player/inventory.store';
import { LandStore } from '../farm/land.store';
import { PlayerStore } from '../player/player.store';

/**
 * The shop: what is on sale, the cart (shared by the four tabs) and the checkout. Money comes from `PlayerStore`,
 * goods go to `InventoryStore`, land is opened through `LandStore`, one block next to the land already owned per block
 * bought. Stock is unlimited (land: up to the blocks left), so nothing is counted down. A failed checkout changes
 * nothing: every check runs before the first change.
 */
@Injectable()
export class ShopStore {
  private readonly _cart = signal<readonly CartLine[]>([]);

  public readonly cart = this._cart.asReadonly();
  private readonly _items = computed<ShopItem[]>(() => buildShopItems(this._farm.registry, this._player.unlockLevel()));
  public readonly lines = computed(() => resolveCart(this._cart(), this.items()));
  private readonly _totals = computed(() => cartTotals(this.lines()));
  public readonly count = computed(() => this.lines().reduce((sum, line) => sum + line.qty, 0));
  /** Blocks still for sale: the most land that can be bought. */
  public readonly landLeft = computed(() => this._land.counts().forSale);
  private readonly _landOwned = computed(() => this._land.counts().owned);

  public items(): ShopItem[] {
    return this._items();
  }

  public totals(): CartTotals {
    return this._totals();
  }

  /** Blocks of land the player owns, the starter block included, for the inventory view. */
  public landOwned(): number {
    return this._landOwned();
  }

  /** Side of a block in tiles, for the land card. */
  public get blockSize(): number {
    return this._land.blockSize;
  }

  constructor(
    @Inject(FARM) private readonly _farm: DemoFarm,
    private readonly _inventory: InventoryStore,
    private readonly _player: PlayerStore,
    private readonly _land: LandStore,
  ) {}

  public qtyInCart(key: string): number {
    return this._cart().find((line) => line.key === key)?.qty ?? 0;
  }

  /** Most of `item` the cart may hold: land is limited by the blocks left, the rest by a sanity cap. */
  public maxQty(item: ShopItem): number {
    return item.tab === 'land' ? this.landLeft() : MAX_LINE_QTY;
  }

  /** Puts `qty` more of an item in the cart, up to its maximum; returns how many were really added. */
  public add(item: ShopItem, qty = 1): number {
    if (item.locked || !Number.isInteger(qty) || qty < 1) return 0;
    const have = this.qtyInCart(item.key);
    const next = Math.min(this.maxQty(item), have + qty);
    if (next <= have) return 0;
    this._setLine(item.key, next);
    return next - have;
  }

  /** Sets a line to `qty`; 0 or less removes it. */
  public setQty(item: ShopItem, qty: number): void {
    if (!Number.isInteger(qty) || qty < 1) return this.remove(item.key);
    this._setLine(item.key, Math.min(this.maxQty(item), qty));
  }

  public remove(key: string): void {
    this._cart.update((cart) => cart.filter((line) => line.key !== key));
  }

  public clear(): void {
    this._cart.set([]);
  }

  /**
   * Pays for the cart. Checks, in order: the cart is not empty, no seed is still locked, enough land is left, enough of
   * each currency. Only then does it take the money, fill the inventory and open the blocks: each one next to the land
   * owned, so several blocks bought at once grow the land outward one after another.
   */
  public checkout(): CheckoutResult {
    const lines = this.lines();
    if (lines.length === 0) return { ok: false, error: { code: 'empty' } };
    const locked = lines.filter((line) => line.item.locked).map((line) => line.item.name.en);
    if (locked.length > 0) return { ok: false, error: { code: 'locked', names: locked } };
    const blocks = lines.filter((line) => line.item.tab === 'land').reduce((sum, line) => sum + line.qty, 0);
    if (blocks > this.landLeft()) return { ok: false, error: { code: 'land', left: this.landLeft() } };
    const totals = this.totals();
    const wallet = this._player.state();
    const short = { silver: Math.max(0, totals.silver - wallet.silver), gold: Math.max(0, totals.gold - wallet.gold) };
    if (short.silver > 0 || short.gold > 0) return { ok: false, error: { code: 'short', ...short } };

    // Land first: it is the only step that can still refuse, so the money is taken last. Each block is picked after the
    // one before it is open, so the next one can sit beside it.
    for (let i = 0; i < blocks; i++) {
      const block = this._land.nextBlock();
      if (!block || !this._land.unlock(block.id).ok) return { ok: false, error: { code: 'land', left: this.landLeft() } };
    }
    this._player.spend('silver', totals.silver);
    this._player.spend('gold', totals.gold);
    for (const line of lines) if (line.item.itemId) this._inventory.add(line.item.itemId, line.qty);
    this._cart.set([]);
    return { ok: true, totals, count: lines.reduce((sum, line) => sum + line.qty, 0) };
  }

  public toSave(): ShopSaveData {
    const { silver, gold } = this._player.state();
    return { version: 1, silver, gold, items: Object.fromEntries(this._inventory.entries()) };
  }

  /**
   * Puts a save back. Bad parts are ignored, never thrown on; returns whether anything was used. The `blockSoils` of an
   * older save (the soil each block was bought as) is ignored: land has no soil types any more.
   */
  public restore(data: unknown): boolean {
    const save = data as Partial<ShopSaveData> | null;
    if (typeof save !== 'object' || save === null || save.version !== 1) return false;
    const whole = (n: unknown): number | undefined => (typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : undefined);
    const silver = whole(save.silver);
    const gold = whole(save.gold);
    this._player.update({ ...(silver !== undefined ? { silver } : {}), ...(gold !== undefined ? { gold } : {}) });
    if (typeof save.items === 'object' && save.items !== null) this._inventory.restore(save.items as Record<string, number>);
    return true;
  }

  private _setLine(key: string, qty: number): void {
    this._cart.update((cart) => (cart.some((line) => line.key === key) ? cart.map((line) => (line.key === key ? { key, qty } : line)) : [...cart, { key, qty }]));
  }
}
