import { ChangeDetectionStrategy, Component, inject, Input, OnChanges, OnDestroy, SimpleChanges } from '@angular/core';
import { LevelUnlock } from '@player/index';
import { I18nService } from '@settings/index';

/** One level-up to announce. `id` changes with every level-up, so the same level can be announced twice. */
export interface LevelUpNotice {
  id: number;
  level: number;
  unlocks: readonly LevelUnlock[];
}

/** How long the banner stays, in ms (the CSS animation fades it out at the end). */
export const LEVEL_UP_BANNER_MS = 4_400;
/** Names listed before the rest are counted as "+N more". */
export const LEVEL_UP_MAX_NAMES = 4;

/**
 * HUD banner at the top centre when the player gains a level (RXF-019): the new level and what it opened. Display only:
 * it shows each notice it is given for `LEVEL_UP_BANNER_MS`, and the game keeps running under it.
 */
@Component({
  selector: 'app-hud-level-up',
  templateUrl: './hud-level-up.component.html',
  styleUrls: ['./hud-level-up.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { role: 'status', 'aria-live': 'polite' },
  standalone: false,
})
export class HudLevelUpComponent implements OnChanges, OnDestroy {
  public readonly i18n = inject(I18nService);

  @Input() public notice: LevelUpNotice | null = null;

  /** The notice on screen, as a list of at most one so that a new one starts its animation again. */
  public shown: LevelUpNotice[] = [];

  private _timer: ReturnType<typeof setTimeout> | null = null;

  public ngOnChanges(changes: SimpleChanges): void {
    if (!changes['notice']) return;
    const notice = this.notice;
    if (!notice || notice.id === this.shown[0]?.id) return;
    this.shown = [notice];
    this._clearTimer();
    this._timer = setTimeout(() => {
      this.shown = [];
      this._timer = null;
    }, LEVEL_UP_BANNER_MS);
  }

  public ngOnDestroy(): void {
    this._clearTimer();
  }

  public title(notice: LevelUpNotice): string {
    return this.i18n.t('levelUp.title', { level: notice.level });
  }

  /** "Unlocked: Carrot, Cow pen +2 more", or '' when the level opened nothing. */
  public unlocksText(notice: LevelUpNotice): string {
    if (notice.unlocks.length === 0) return '';
    const language = this.i18n.language;
    const names = notice.unlocks.slice(0, LEVEL_UP_MAX_NAMES).map((unlock) => unlock.name[language]);
    const rest = notice.unlocks.length - names.length;
    const items = rest > 0 ? `${names.join(', ')} ${this.i18n.t('levelUp.more', { n: rest })}` : names.join(', ');
    return this.i18n.t('levelUp.unlocked', { items });
  }

  private _clearTimer(): void {
    if (this._timer === null) return;
    clearTimeout(this._timer);
    this._timer = null;
  }
}
