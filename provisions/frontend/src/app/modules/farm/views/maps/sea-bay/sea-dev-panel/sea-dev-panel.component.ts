import { ChangeDetectionStrategy, Component, computed, EventEmitter, inject, Output } from '@angular/core';
import {
  buildAllSeaTiles,
  changeSeaBatch,
  cleanSeaWater,
  clearSeaTile,
  giveSeaItems,
  readyAllSeaBatches,
  SEA_DEV_BATCH_CHANGES,
  SEA_WEATHERS,
  SeaDevBatchChange,
  SeaFarmState,
  seaDevGifts,
  SeaWeather,
} from '@aquaculture/index';
import { xpToNextLevel } from '@player/index';
import { I18nService, TranslationKey } from '@settings/index';
import { PlayerStore, SeaFarmStore, SeaUiStore } from '@state/index';
import { speciesName } from '../sea-format';

const MINUTE = 60_000;

/** The time skips the panel offers. */
export const SEA_DEV_SKIPS: readonly { ms: number; labelKey: TranslationKey }[] = [
  { ms: MINUTE, labelKey: 'seaDev.skip.1m' },
  { ms: 10 * MINUTE, labelKey: 'seaDev.skip.10m' },
  { ms: 60 * MINUTE, labelKey: 'seaDev.skip.1h' },
  { ms: 6 * 60 * MINUTE, labelKey: 'seaDev.skip.6h' },
];

/** What each "give" button gives. */
export const SEA_DEV_GIFTS = { silver: 100_000, packs: 2 } as const;

/** The key that shows or hides the panel, as on the demo farm. */
export const SEA_DEV_KEY = { code: 'Backquote', label: '`' } as const;

/**
 * Dev panel of the Sea bay (demo farm only): skips time, holds a weather, gives coins, levels and items, changes the batch
 * and the water of the tile picked or of every tile, and copies or resets the farm. Like the demo farm's tools it changes the game
 * through the stores itself; the cheats are the pure functions of `sea-farm-dev.ts`. What happened goes out as `notice`.
 */
@Component({
  selector: 'app-sea-dev-panel',
  templateUrl: './sea-dev-panel.component.html',
  styleUrls: ['./sea-dev-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeaDevPanelComponent {
  @Output() closed = new EventEmitter<void>();
  @Output() notice = new EventEmitter<string>();

  public readonly sea = inject(SeaFarmStore);
  public readonly ui = inject(SeaUiStore);
  public readonly i18n = inject(I18nService);
  private readonly _player = inject(PlayerStore);

  public readonly skips = SEA_DEV_SKIPS;
  public readonly gifts = SEA_DEV_GIFTS;
  public readonly batchChanges = SEA_DEV_BATCH_CHANGES;
  public readonly weathers = SEA_WEATHERS;
  public readonly toggleKey = SEA_DEV_KEY.label;
  /** The level at which every species of the data is unlocked. */
  public readonly allSpeciesLevel = Math.max(1, ...this.sea.factory.all().map((model) => model.species.unlockLevel));

  public readonly tile = computed(() => {
    const index = this.ui.selected();
    return index === null ? null : (this.sea.tiles()[index] ?? null);
  });
  public readonly level = computed(() => this._player.state().level);
  public readonly xpText = computed(() => {
    const { level, xp } = this._player.progress();
    return this.i18n.t('seaDev.level', { level, xp, next: xpToNextLevel(level) });
  });
  public readonly clock = computed(() => new Date(this.sea.state().updatedAt).toLocaleTimeString(this.i18n.language === 'vi' ? 'vi-VN' : 'en-US'));

  // ------------------------------------------------------------ time

  public skip(ms: number, labelKey: TranslationKey): void {
    this.sea.devSkip(ms);
    this.notice.emit(this.i18n.t('seaDev.skipped', { time: this.i18n.t(labelKey) }));
  }

  // ------------------------------------------------------------ weather

  /** Holds a weather in the bay to test its look, or (null) lets the forecast run again. */
  public forceWeather(weather: SeaWeather | null): void {
    if (!this.sea.devForceWeather(weather)) {
      this.notice.emit(this.i18n.t('seaDev.nothing'));
      return;
    }
    this.notice.emit(weather ? this.i18n.t('seaDev.weather.held', { weather: this.weatherName(weather) }) : this.i18n.t('seaDev.weather.released'));
  }

  public weatherName(weather: SeaWeather): string {
    return this.i18n.t(`seaWx.${weather}`);
  }

  public weatherText(): string {
    const weather = this.sea.weather();
    return this.i18n.t('seaDev.weather.now', { weather: this.weatherName(weather.now), next: this.weatherName(weather.next) });
  }

  /** The weather held by the panel, or null while the forecast runs. */
  public held(): SeaWeather | null {
    const weather = this.sea.weather();
    return weather.forced ? weather.now : null;
  }

  // ------------------------------------------------------------ player

  public giveCoins(): void {
    this._player.earn('silver', SEA_DEV_GIFTS.silver);
    this.notice.emit(this.i18n.t('seaDev.gaveCoins', { n: this.amount(SEA_DEV_GIFTS.silver) }));
  }

  public levelUp(): void {
    this._toLevel(this.level() + 1);
  }

  /** Up to the level that unlocks every species. */
  public unlockAll(): void {
    this._toLevel(Math.max(this.level(), this.allSpeciesLevel));
  }

  public giveItems(): void {
    const items = seaDevGifts(this.sea.config, this.sea.factory, SEA_DEV_GIFTS.packs);
    this.sea.devApply((state) => giveSeaItems(state, items));
    this.notice.emit(this.i18n.t('seaDev.gaveItems', { n: SEA_DEV_GIFTS.packs }));
  }

  // ------------------------------------------------------------ the tile picked

  public changeBatch(change: SeaDevBatchChange): void {
    const index = this.ui.selected();
    if (index === null) return;
    this._run((state, now) => changeSeaBatch(state, index, change, now, this.sea.config, this.sea.factory), `seaDev.batch.${change}.done`);
  }

  public cleanTile(): void {
    const index = this.ui.selected();
    if (index !== null) this._run((state) => cleanSeaWater(state, index), 'seaDev.cleaned');
  }

  public clearTile(): void {
    const index = this.ui.selected();
    if (index !== null) this._run((state) => clearSeaTile(state, index), 'seaDev.cleared');
  }

  // ------------------------------------------------------------ every tile

  public buildAll(): void {
    this._run((state) => buildAllSeaTiles(state), 'seaDev.builtAll');
  }

  public readyAll(): void {
    this._run((state, now) => readyAllSeaBatches(state, now, this.sea.config, this.sea.factory), 'seaDev.readyAll');
  }

  public cleanAll(): void {
    this._run((state) => cleanSeaWater(state, null), 'seaDev.cleanedAll');
  }

  public clearAll(): void {
    this._run((state) => clearSeaTile(state, null), 'seaDev.clearedAll');
  }

  // ------------------------------------------------------------ data

  /** The saved state as JSON, to the clipboard. */
  public async copyState(): Promise<void> {
    try {
      await navigator.clipboard.writeText(JSON.stringify(this.sea.toSave(), null, 2));
      this.notice.emit(this.i18n.t('seaDev.copied'));
    } catch {
      this.notice.emit(this.i18n.t('seaDev.copyFailed'));
    }
  }

  public reset(): void {
    this.sea.devReset();
    this.ui.select(null);
    this.notice.emit(this.i18n.t('seaDev.resetDone'));
  }

  // ------------------------------------------------------------ text

  public tileTitle(): string {
    const tile = this.tile();
    if (!tile) return '';
    const status = this.i18n.t(`sea.status.${tile.status}`);
    const what = tile.species ? `${speciesName(this.sea.factory, tile.species.id, this.i18n)} ×${tile.count}` : '';
    return this.i18n.t('seaDev.tile', { x: tile.x, y: tile.y, status, what });
  }

  public tileStats(): string {
    const tile = this.tile();
    if (!tile) return '';
    const parts = [this.i18n.t('seaDev.water', { o: Math.round(tile.water.oxygen), c: Math.round(tile.water.cleanliness), s: tile.score })];
    if (tile.batch) {
      parts.unshift(this.i18n.t('seaDev.stats', { g: Math.round(tile.growth * 100), h: Math.round(tile.health), u: Math.round(tile.hunger) }));
      const { molts, moltCount } = tile.details;
      if (moltCount !== undefined) parts.push(this.i18n.t('seaDev.molts', { n: molts ?? 0, of: moltCount }));
    }
    return parts.join(' · ');
  }

  public batchLabel(change: SeaDevBatchChange): string {
    return this.i18n.t(`seaDev.batch.${change}`);
  }

  public amount(n: number): string {
    return n.toLocaleString('en-US');
  }

  private _toLevel(target: number): void {
    const { level, xp } = this._player.progress();
    let need = -xp;
    for (let l = level; l < target; l++) need += xpToNextLevel(l);
    if (need > 0) this._player.gainXp(need);
    this.notice.emit(this.i18n.t('seaDev.leveled', { level: this.level() }));
  }

  private _run(change: (state: SeaFarmState, now: number) => SeaFarmState, done: TranslationKey): void {
    this.notice.emit(this.i18n.t(this.sea.devApply(change) ? done : 'seaDev.nothing'));
  }
}
