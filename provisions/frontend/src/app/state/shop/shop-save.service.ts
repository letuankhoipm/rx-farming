import { effect, Inject, Injectable, Injector, NgZone, OnDestroy, Optional } from '@angular/core';
import { readJson, removeKey, writeJson } from '@settings/safe-storage';
import { ShopSaveData } from '@state/shop/shop.types';
import { AquacultureStore } from '../animals/aquaculture.store';
import { GAME_MODE, GameModeConfig } from '../game-mode';
import { InventoryStore } from '../player/inventory.store';
import { LOCAL_SAVE_LISTENER, LocalSaveListener } from '../player/local-save-listener';
import { PlayerStore } from '../player/player.store';
import { LivestockStore } from '../animals/livestock.store';
import { SeaFarmStore } from '../animals/sea-farm.store';
import { shopSaveKey } from '../player/save-keys';
import { ShopStore } from './shop.store';

/**
 * Keeps money, items and bought land in `localStorage` next to the farm save (key `<saveKey>:shop`), so a reload loses
 * nothing. The player's level and XP and the world map with its aquaculture (RXF-015) and the Sea bay farm (RXF-016) ride along, so the cloud save
 * carries them too. Writes follow every change a moment later, and once more when the page hides. Without a save key it
 * does nothing. Bought land is part of the farm save, not of this one.
 */
@Injectable()
export class ShopSaveService implements OnDestroy {
  private _stop: (() => void) | null = null;
  private _timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly _shop: ShopStore,
    private readonly _player: PlayerStore,
    private readonly _inventory: InventoryStore,
    private readonly _world: AquacultureStore,
    private readonly _sea: SeaFarmStore,
    private readonly _livestock: LivestockStore,
    @Inject(GAME_MODE) private readonly _mode: GameModeConfig,
    private readonly _injector: Injector,
    private readonly _zone: NgZone,
    @Optional() @Inject(LOCAL_SAVE_LISTENER) private readonly _listener: LocalSaveListener | null = null,
  ) {}

  public start(): void {
    const key = this._key;
    if (!key || this._stop) return;
    this._restore(readJson(key));
    let first = true;
    const ref = effect(
      () => {
        // Reading the signals is what subscribes the effect.
        this._player.state();
        this._inventory.entries();
        // Only actions: time going by is replayed from the save.
        this._world.revision();
        this._sea.revision();
        this._livestock.revision();
        if (first) first = false;
        else this._schedule();
      },
      { injector: this._injector },
    );
    window.addEventListener('pagehide', this._flush);
    this._stop = () => {
      ref.destroy();
      window.removeEventListener('pagehide', this._flush);
    };
  }

  /** Writes now. The listener (the cloud sync) hears of it only when a change was waiting, as in `FarmSaveService`. */
  public saveNow(): void {
    const changed = this._timer !== null;
    this._cancel();
    const key = this._key;
    if (!key) return;
    writeJson(key, this._data());
    if (changed && this._mode.saveKey) this._listener?.localSaved(this._mode.saveKey);
  }

  /** Deletes the saved wallet (dev reset). */
  public clear(): void {
    this._cancel();
    this.stop();
    if (this._key) removeKey(this._key);
  }

  public stop(): void {
    if (this._timer !== null) this.saveNow();
    this._stop?.();
    this._stop = null;
  }

  public ngOnDestroy(): void {
    this.stop();
  }

  private _data(): ShopSaveData {
    return { ...this._shop.toSave(), ...this._player.progress(), world: this._world.toSave(), sea: this._sea.toSave(), livestock: this._livestock.toSave() };
  }

  /** Money and items first, then level and XP, then the world, which runs the time gone by since the save. */
  private _restore(data: unknown): void {
    if (!this._shop.restore(data)) return;
    const save = data as Partial<ShopSaveData>;
    this._player.restoreProgress(save.level, save.xp);
    if (save.world !== undefined) this._world.restore(save.world);
    if (save.sea !== undefined) this._sea.restore(save.sea);
    if (save.livestock !== undefined) this._livestock.restore(save.livestock);
  }

  private get _key(): string | null {
    return this._mode.saveKey ? shopSaveKey(this._mode.saveKey) : null;
  }

  private readonly _flush = (): void => this.saveNow();

  private _schedule(): void {
    this._cancel();
    this._zone.runOutsideAngular(() => (this._timer = setTimeout(() => this.saveNow(), 500)));
  }

  private _cancel(): void {
    if (this._timer === null) return;
    clearTimeout(this._timer);
    this._timer = null;
  }
}
