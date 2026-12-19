import { computed, Inject, Injectable, signal } from '@angular/core';
import { MAX_LINE_QTY, buildShopItems, cartTotals, resolveCart } from '@modules/shop/shop-catalog.func';
import { CartLine, CheckoutResult, ShopItem, ShopSaveData } from '@modules/shop/shop.types';
import { DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { FARM } from './farm.token';
import { InventoryStore } from './inventory.store';
import { LandStore } from './land.store';
import { PlayerStore } from './player.store';

/**
 * The shop: what is on sale, the cart (shared by the four tabs) and the checkout. Money comes from `PlayerStore`,
 * goods go to `InventoryStore`, land is opened through `LandStore`. Stock is unlimited, so nothing is counted down.
 * A failed checkout changes nothing: every check runs before the first change.
 */
@Injectable()
export class ShopStore {
  private readonly _cart = signal<readonly CartLine[]>([]);
  private readonly _blockSoils = signal<Readonly<Record<string, string>>>({});

  public readonly cart = this._cart.asReadonly();
  /** Block id -> soil it was bought as; saved with the wallet. */
  public readonly blockSoils = this._blockSoils.asReadonly();
  public readonly items = computed<ShopItem[]>(() => buildShopItems(this._farm.registry, this._player.state().level));
  public readonly lines = computed(() => resolveCart(this._cart(), this.items()));
  public readonly totals = computed(() => cartTotals(this.lines()));
  public readonly count = computed(() => this.lines().reduce((sum, line) => sum + line.qty, 0));
  /** Blocks still for sale: the most land that can be bought. */
  public readonly landLeft = computed(() => this._land.blocks().filter((block) => block.status === 'locked-purchasable').length);
  /** Land blocks owned per soil, for the inventory view. */
  public readonly soilsOwned = computed(() => {
    const owned = new Map<string, number>();
    for (const soil of Object.values(this._blockSoils())) owned.set(soil, (owned.get(soil) ?? 0) + 1);
    return owned;
  });

  constructor(
    @Inject(FARM) private readonly _farm: DemoFarm,
    private readonly _inventory: InventoryStore,
    private readonly _player: PlayerStore,
    private readonly _land: LandStore,
  ) {}

  public qtyInCart(key: string): number {
    return this._cart().find((line) => line.key === key)?.qty ?? 0;
  }

  /** Most of `item` the cart may hold: land is limited by the blocks left (shared by all soils), the rest by a sanity cap. */
  public maxQty(item: ShopItem): number {
    if (item.tab !== 'soil') return MAX_LINE_QTY;
    const others = this.lines().reduce((sum, line) => (line.item.tab === 'soil' && line.item.key !== item.key ? sum + line.qty : sum), 0);
    return Math.max(0, this.landLeft() - others);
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
   * each currency. Only then does it take the money, fill the inventory and open one block per parcel of soil.
   */
  public checkout(): CheckoutResult {
    const lines = this.lines();
    if (lines.length === 0) return { ok: false, error: { code: 'empty' } };
    const locked = lines.filter((line) => line.item.locked).map((line) => line.item.name.en);
    if (locked.length > 0) return { ok: false, error: { code: 'locked', names: locked } };
    const parcels = lines.filter((line) => line.item.tab === 'soil').reduce((sum, line) => sum + line.qty, 0);
    if (parcels > this.landLeft()) return { ok: false, error: { code: 'land', left: this.landLeft() } };
    const totals = this.totals();
    const wallet = this._player.state();
    const short = { silver: Math.max(0, totals.silver - wallet.silver), gold: Math.max(0, totals.gold - wallet.gold) };
    if (short.silver > 0 || short.gold > 0) return { ok: false, error: { code: 'short', ...short } };

    // Land first: it is the only step that can still refuse, so the money is taken last.
    const bought: Record<string, string> = {};
    const free = this._land.blocks().filter((block) => block.status === 'locked-purchasable');
    let next = 0;
    for (const line of lines.filter((l) => l.item.tab === 'soil')) {
      for (let i = 0; i < line.qty; i++) {
        const block = free[next++];
        if (!this._land.unlock(block.id).ok) return { ok: false, error: { code: 'land', left: this.landLeft() } };
        bought[block.id] = line.item.id;
      }
    }
    this._player.spend('silver', totals.silver);
    this._player.spend('gold', totals.gold);
    for (const line of lines) if (line.item.itemId) this._inventory.add(line.item.itemId, line.qty);
    if (parcels > 0) this._blockSoils.update((soils) => ({ ...soils, ...bought }));
    this._cart.set([]);
    return { ok: true, totals, count: lines.reduce((sum, line) => sum + line.qty, 0) };
  }

  public toSave(): ShopSaveData {
    const { silver, gold } = this._player.state();
    return { version: 1, silver, gold, items: Object.fromEntries(this._inventory.entries()), blockSoils: { ...this._blockSoils() } };
  }

  /** Puts a save back. Bad parts are ignored, never thrown on; returns whether anything was used. */
  public restore(data: unknown): boolean {
    const save = data as Partial<ShopSaveData> | null;
    if (typeof save !== 'object' || save === null || save.version !== 1) return false;
    const whole = (n: unknown): number | undefined => (typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : undefined);
    const silver = whole(save.silver);
    const gold = whole(save.gold);
    this._player.update({ ...(silver !== undefined ? { silver } : {}), ...(gold !== undefined ? { gold } : {}) });
    if (typeof save.items === 'object' && save.items !== null) this._inventory.restore(save.items as Record<string, number>);
    if (typeof save.blockSoils === 'object' && save.blockSoils !== null) {
      const known = new Map(this._land.blocks().map((block) => [block.id, block.status]));
      this._blockSoils.set(Object.fromEntries(Object.entries(save.blockSoils).filter(([id, soil]) => known.get(id) === 'unlocked' && typeof soil === 'string')));
    }
    return true;
  }

  private _setLine(key: string, qty: number): void {
    this._cart.update((cart) => (cart.some((line) => line.key === key) ? cart.map((line) => (line.key === key ? { key, qty } : line)) : [...cart, { key, qty }]));
  }
}
