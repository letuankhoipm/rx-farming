import { Injectable, signal } from '@angular/core';
import { Inventory } from '@farming/index';

/**
 * The player's items as a signal. The farming domain changes it through the `Inventory` port; everything that reads
 * `count()` inside a template or a `computed` follows the stock on its own.
 */
@Injectable()
export class InventoryStore implements Inventory {
  private readonly _items = signal<ReadonlyMap<string, number>>(new Map());

  public count(itemId: string): number {
    return this._items().get(itemId) ?? 0;
  }

  public add(itemId: string, n: number): void {
    this._change(itemId, n);
  }

  public remove(itemId: string, n: number): void {
    this._change(itemId, -n);
  }

  // TODO(spec): is there a stack limit?
  public canAdd(): boolean {
    return true;
  }

  private _change(itemId: string, delta: number): void {
    this._items.update((items) => new Map(items).set(itemId, Math.max(0, (items.get(itemId) ?? 0) + delta)));
  }
}
