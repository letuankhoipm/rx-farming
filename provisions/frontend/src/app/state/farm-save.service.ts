import { Inject, Injectable, NgZone, OnDestroy } from '@angular/core';
import { PlantingEventName } from '@farming/index';
import { DemoFarm, snapshotFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { removeKey, writeJson } from '@settings/safe-storage';
import { FARM } from './farm.token';
import { GAME_MODE, GameModeConfig } from './game-mode';

/** Changes that are worth a save. Watering rounds and ticks come often, so saves wait for a quiet moment. */
const SAVE_EVENTS: readonly PlantingEventName[] = [
  'TileTilled',
  'CropPlanted',
  'PlotWatered',
  'CropStageAdvanced',
  'CropWithered',
  'CropHarvested',
  'CropCleared',
  'CropMoved',
  'DayEnded',
  'WeatherChanged',
  'StormStarted',
  'StormEnded',
  'PestsAppeared',
  'PestsRemoved',
  'CropCovered',
  'CropUncovered',
  'PlotBlockUnlocked',
  'PlotBlockLocked',
];

/** How long after the last change the save is written. */
export const SAVE_DELAY_MS = 1000;

/**
 * Keeps the running game in `localStorage` under the key of its mode (`GAME_MODE.saveKey`), so each route has a save of
 * its own. The farm is read back by `createFarm`. A mode without a key saves nothing.
 */
@Injectable()
export class FarmSaveService implements OnDestroy {
  private _off: (() => void)[] = [];
  private _timer: ReturnType<typeof setTimeout> | null = null;
  /** Set once the save was deleted: nothing may write it again before the page reloads. */
  private _cleared = false;

  constructor(
    @Inject(FARM) private readonly _farm: DemoFarm,
    @Inject(GAME_MODE) private readonly _mode: GameModeConfig,
    private readonly _zone: NgZone,
  ) {}

  public start(): void {
    if (!this._mode.saveKey || this._off.length > 0) return;
    this._off = SAVE_EVENTS.map((name) => this._farm.bus.on(name, () => this._schedule()));
    this._off.push(this._farm.house.on('houseMoved', () => this._schedule()));
    window.addEventListener('pagehide', this._flush);
  }

  /** Writes the save now (a pending one included). */
  public saveNow(): void {
    this._cancel();
    if (this._mode.saveKey && !this._cleared) writeJson(this._mode.saveKey, snapshotFarm(this._farm));
  }

  /** Deletes the save and stops saving, so the next load starts a new game (dev reset). */
  public clear(): void {
    this._cleared = true;
    this._cancel();
    if (this._mode.saveKey) removeKey(this._mode.saveKey);
  }

  public stop(): void {
    if (this._timer !== null) this.saveNow();
    this._off.forEach((off) => off());
    this._off = [];
    window.removeEventListener('pagehide', this._flush);
  }

  public ngOnDestroy(): void {
    this.stop();
  }

  private readonly _flush = (): void => this.saveNow();

  private _schedule(): void {
    if (this._cleared) return;
    this._cancel();
    // Outside the zone: a pending save is no reason to check the view.
    this._zone.runOutsideAngular(() => (this._timer = setTimeout(() => this.saveNow(), SAVE_DELAY_MS)));
  }

  private _cancel(): void {
    if (this._timer === null) return;
    clearTimeout(this._timer);
    this._timer = null;
  }
}
