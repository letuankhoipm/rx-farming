import { Injectable, signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';

/** The tab the panel opens on. */
export const DEFAULT_ADJUST_TAB = 'settings';

export type AdjustPanelEvent = { type: 'opened' } | { type: 'closed' };

/**
 * Whether the control panel is open and which tab shows. Other systems listen to `events$`: the game session pauses
 * the clock, the farm screen stops its animations, the farm UI turns its shortcuts off.
 */
@Injectable()
export class AdjustPanelStore {
  private readonly _open = signal(false);
  private readonly _activeTab = signal(DEFAULT_ADJUST_TAB);
  private readonly _events = new Subject<AdjustPanelEvent>();

  public readonly isOpen = this._open.asReadonly();
  public readonly activeTab = this._activeTab.asReadonly();
  public readonly events$: Observable<AdjustPanelEvent> = this._events.asObservable();

  /** Opens on the default tab, or on `tab`. Does nothing when already open. */
  public open(tab: string = DEFAULT_ADJUST_TAB): void {
    if (this._open()) return;
    this._activeTab.set(tab);
    this._open.set(true);
    this._events.next({ type: 'opened' });
  }

  public close(): void {
    if (!this._open()) return;
    this._open.set(false);
    this._events.next({ type: 'closed' });
  }

  public toggle(): void {
    if (this._open()) this.close();
    else this.open();
  }

  public selectTab(tab: string): void {
    this._activeTab.set(tab);
  }
}
