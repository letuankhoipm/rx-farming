import { effect, Inject, Injectable, Injector, NgZone, OnDestroy } from '@angular/core';
import { readJson, removeKey, writeJson } from '@settings/safe-storage';
import { GAME_MODE, GameModeConfig } from './game-mode';
import { InventoryStore } from './inventory.store';
import { PlayerStore } from './player.store';
import { ShopStore } from './shop.store';

const SUFFIX = ':shop';

/**
 * Keeps money, items and bought land in `localStorage` next to the farm save (key `<saveKey>:shop`), so a reload loses
 * nothing. Writes follow every change a moment later, and once more when the page hides. Without a save key it does
 * nothing. Land is part of the farm save; this only remembers which soil each block was bought as.
 */
@Injectable()
export class ShopSaveService implements OnDestroy {
  private _stop: (() => void) | null = null;
  private _timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly _shop: ShopStore,
    private readonly _player: PlayerStore,
    private readonly _inventory: InventoryStore,
    @Inject(GAME_MODE) private readonly _mode: GameModeConfig,
    private readonly _injector: Injector,
    private readonly _zone: NgZone,
  ) {}

  public start(): void {
    const key = this._key;
    if (!key || this._stop) return;
    this._shop.restore(readJson(key));
    let first = true;
    const ref = effect(
      () => {
        // Reading the signals is what subscribes the effect.
        this._player.state();
        this._inventory.entries();
        this._shop.blockSoils();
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

  public saveNow(): void {
    this._cancel();
    if (this._key) writeJson(this._key, this._shop.toSave());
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

  private get _key(): string | null {
    return this._mode.saveKey ? this._mode.saveKey + SUFFIX : null;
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
