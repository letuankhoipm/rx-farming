import { Injectable, signal } from '@angular/core';
import { TilePoint } from '@farming/index';

/**
 * State of the debug tools of the demo farm. Provided by its page only: the garden injects it as optional and, when it is
 * there, shows the grid and FPS it asks for and reports the tile under the pointer.
 */
@Injectable()
export class DevToolsStore {
  private readonly _open = signal(true);
  private readonly _gridVisible = signal(true);
  private readonly _perfVisible = signal(false);
  private readonly _housePlacing = signal(false);
  private readonly _hoverTile = signal<TilePoint | null>(null, { equal: (a, b) => a?.x === b?.x && a?.y === b?.y });

  public readonly open = this._open.asReadonly();
  public readonly gridVisible = this._gridVisible.asReadonly();
  public readonly perfVisible = this._perfVisible.asReadonly();

  /** The house follows the pointer and a click puts it down. */
  public housePlacing(): boolean {
    return this._housePlacing();
  }

  /** Any tile, locked or not; `null` off the map. */
  public hoverTile(): TilePoint | null {
    return this._hoverTile();
  }

  public toggleOpen(): void {
    this._open.update((open) => !open);
  }

  public setGridVisible(visible: boolean): void {
    this._gridVisible.set(visible);
  }

  public setHousePlacing(placing: boolean): void {
    this._housePlacing.set(placing);
  }

  public setPerfVisible(visible: boolean): void {
    this._perfVisible.set(visible);
  }

  /** Called on every pointer move; the signal changes only when the tile does. */
  public setHoverTile(tile: TilePoint | null): void {
    this._hoverTile.set(tile ? { x: tile.x, y: tile.y } : null);
  }
}
