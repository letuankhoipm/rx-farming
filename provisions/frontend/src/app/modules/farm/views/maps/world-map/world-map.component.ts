import { ChangeDetectionStrategy, Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LocalText } from '@aquaculture/index';
import { I18nService } from '@settings/index';
import { AquacultureStore, FarmUiStore, GAME_MODE, GameSessionService, PlayerStore, RegionView } from '@state/index';
import { errorText, formatCoins, localText } from '../aqua-shared/aqua-format';
import { gameUrl, REGION_PATHS } from '../world-routes';

/** Where each region's card sits on the map, in % of the screen. A region the map does not know goes to the next free spot. */
const SPOTS: Readonly<Record<string, { x: number; y: number }>> = {
  farm: { x: 5, y: 30 },
  pond: { x: 21, y: 76 },
  'sea-bay': { x: 52, y: 28 },
  offshore: { x: 68, y: 58 },
};
const SPARE_SPOTS = [
  { x: 40, y: 82 },
  { x: 80, y: 30 },
];

const NOTICE_MS = 2600;

/**
 * `/game/<mode>/map`: the world map. Each region shows its name, what lives there and whether it is open; an open one
 * opens its screen, a locked one shows what it takes and, once the player has it, sells it after a confirmation.
 */
@Component({
  selector: 'app-world-map',
  templateUrl: './world-map.component.html',
  styleUrls: ['./world-map.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class WorldMapComponent implements OnInit, OnDestroy {
  public readonly store = inject(AquacultureStore);
  public readonly i18n = inject(I18nService);
  public readonly player = inject(PlayerStore);
  private readonly _ui = inject(FarmUiStore);
  private readonly _session = inject(GameSessionService);
  private readonly _router = inject(Router);
  private readonly _mode = inject(GAME_MODE);

  private readonly _lockedId = signal<string | null>(null);
  private readonly _confirming = signal(false);
  private readonly _notice = signal<string | null>(null);
  private _noticeTimer: ReturnType<typeof setTimeout> | null = null;

  /** The locked region whose requirements are shown (or whose purchase is being confirmed). */
  public readonly locked = computed(() => this.store.regions().find((region) => region.config.id === this._lockedId()) ?? null);
  public readonly confirming = this._confirming.asReadonly();
  public readonly notice = this._notice.asReadonly();
  /** The deep sea is grey while Offshore is locked. */
  public readonly deepOpen = computed(() => this.store.regions().some((region) => region.config.storm && region.access.open));

  public ngOnInit(): void {
    // Opened straight from its address, the map ends the loading screen, as the garden does.
    this._session.markLoaded();
  }

  public ngOnDestroy(): void {
    if (this._noticeTimer !== null) clearTimeout(this._noticeTimer);
    if (this._ui.view().dialog === 'region') this._ui.closeDialog();
  }

  public name(text: LocalText): string {
    return localText(text, this.i18n);
  }

  public coins(n: number): string {
    return formatCoins(n, this.i18n);
  }

  public spot(region: RegionView, index: number): { x: number; y: number } {
    return SPOTS[region.config.id] ?? SPARE_SPOTS[index % SPARE_SPOTS.length];
  }

  /** An open region opens its screen; a locked one shows what it takes. */
  public open(region: RegionView): void {
    if (region.access.open) {
      void this._router.navigateByUrl(gameUrl(this._mode.id, REGION_PATHS[region.config.id] ?? region.config.id));
      return;
    }
    this._lockedId.set(region.config.id);
    this._ui.openDialog('region');
  }

  public closeLock(): void {
    this._lockedId.set(null);
    this._confirming.set(false);
    this._ui.closeDialog();
  }

  /** The requirements are met: ask before taking the coins. */
  public askUnlock(): void {
    this._confirming.set(true);
  }

  public confirmUnlock(): void {
    const region = this.locked();
    if (!region) return this.closeLock();
    const result = this.store.unlock(region.config.id);
    this._flash(result.ok ? this.i18n.t('lock.done', { name: this.name(region.config.name) }) : errorText(result.error, this.i18n));
    this.closeLock();
  }

  private _flash(text: string): void {
    this._notice.set(text);
    if (this._noticeTimer !== null) clearTimeout(this._noticeTimer);
    this._noticeTimer = setTimeout(() => this._notice.set(null), NOTICE_MS);
  }
}
