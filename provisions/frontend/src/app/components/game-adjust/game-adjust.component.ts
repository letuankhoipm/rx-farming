import { ChangeDetectionStrategy, Component, computed, effect, Inject, OnDestroy, signal } from '@angular/core';
import { AdjustPanelStore, I18nService } from '@settings/index';
import { ADJUST_TABS, AdjustTab } from './game-adjust-tabs.config';

/** Length of the fade and scale of opening and closing; the panel stays in the page this long after it closes. */
export const ADJUST_ANIMATION_MS = 180;

/**
 * The control panel (Esc). It only draws: whether it is open lives in `AdjustPanelStore`, and the game is paused by
 * whoever listens to the store's events. Its tabs come from `ADJUST_TABS`.
 */
@Component({
  selector: 'app-game-adjust',
  templateUrl: './game-adjust.component.html',
  styleUrls: ['./game-adjust.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class GameAdjustComponent implements OnDestroy {
  /** In the page (it stays there while the closing animation plays). */
  public readonly rendered = signal(false);
  /** Drawn at full size and opacity; the CSS transition runs when this flips. */
  public readonly shown = signal(false);

  public readonly activeTab = computed<AdjustTab>(() => this.tabs.find((tab) => tab.id === this.panel.activeTab()) ?? this.tabs[0]);

  private _timer: ReturnType<typeof setTimeout> | null = null;
  private _returnFocusTo: HTMLElement | null = null;

  constructor(
    public readonly panel: AdjustPanelStore,
    public readonly i18n: I18nService,
    @Inject(ADJUST_TABS) public readonly tabs: readonly AdjustTab[],
  ) {
    effect(() => (this.panel.isOpen() ? this._show() : this._hide()));
  }

  public ngOnDestroy(): void {
    this._clearTimer();
  }

  public tabId(tab: AdjustTab): string {
    return `rxf-adjust-tab-${tab.id}`;
  }

  public panelId(tab: AdjustTab): string {
    return `rxf-adjust-panel-${tab.id}`;
  }

  /** Arrow keys, Home and End move between the tabs and open the one they land on. */
  public onTabKeydown(event: KeyboardEvent, index: number): void {
    const last = this.tabs.length - 1;
    const target = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: last }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const next = this.tabs[(target + this.tabs.length) % this.tabs.length];
    this.panel.selectTab(next.id);
    document.getElementById(this.tabId(next))?.focus();
  }

  private _show(): void {
    this._clearTimer();
    this._returnFocusTo ??= document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.rendered.set(true);
    // One tick later, so the closed look is drawn first and the transition has something to run from.
    this._timer = setTimeout(() => {
      this.shown.set(true);
      document.getElementById(this.tabId(this.activeTab()))?.focus();
    }, 16);
  }

  private _hide(): void {
    if (!this.rendered()) return;
    this._clearTimer();
    this.shown.set(false);
    this._timer = setTimeout(
      () => {
        this.rendered.set(false);
        this._returnFocusTo?.focus();
        this._returnFocusTo = null;
      },
      prefersReducedMotion() ? 0 : ADJUST_ANIMATION_MS,
    );
  }

  private _clearTimer(): void {
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = null;
  }
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
