import { computed, Injectable, signal } from '@angular/core';
import { Inventory } from '@farming/index';

/**
 * The player's items as a signal. The farming domain changes it through the `Inventory` port; everything that reads
 * `count()` inside a template or a `computed` follows the stock on its own.
 */
@Injectable()
export class InventoryStore implements Inventory {
  private readonly _items = signal<ReadonlyMap<string, number>>(new Map());

  private readonly _entries = computed(() => [...this._items()].filter(([, n]) => n > 0));

  /** Every item in stock (count > 0) as plain JSON, for saving and for lists. */
  public entries(): [string, number][] {
    return this._entries();
  }

  public count(itemId: string): number {
    return this._items().get(itemId) ?? 0;
  }

  public add(itemId: string, n: number): void {
    this._change(itemId, n);
  }

  public remove(itemId: string, n: number): void {
    this._change(itemId, -n);
  }

  /** Replaces the whole stock (a save being loaded); anything that is not a positive whole number is dropped. */
  public restore(items: Readonly<Record<string, number>>): void {
    this._items.set(new Map(Object.entries(items).filter(([, n]) => Number.isInteger(n) && n > 0)));
  }

  /** No stack limit: the shop stock is unlimited, and so is what the player can hold. */
  public canAdd(): boolean {
    return true;
  }

  private _change(itemId: string, delta: number): void {
    this._items.update((items) => new Map(items).set(itemId, Math.max(0, (items.get(itemId) ?? 0) + delta)));
  }
}
