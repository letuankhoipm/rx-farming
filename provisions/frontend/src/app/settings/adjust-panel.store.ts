import { Injectable, signal } from '@angular/core';
import { Subject, Subscription } from 'rxjs';

/** The tab the panel opens on. */
export const DEFAULT_ADJUST_TAB = 'settings';

export type AdjustPanelEvent = { type: 'opened' } | { type: 'closed' };

/**
 * Whether the control panel is open and which tab shows. Other systems listen with `onEvent`: the game session pauses
 * the clock, the farm screen stops its animations, the farm UI turns its shortcuts off.
 */
@Injectable()
export class AdjustPanelStore {
  private readonly _open = signal(false);
  private readonly _activeTab = signal(DEFAULT_ADJUST_TAB);
  private readonly _events = new Subject<AdjustPanelEvent>();

  /** Calls `listener` each time the panel opens or closes, until the subscription ends. */
  public onEvent(listener: (event: AdjustPanelEvent) => void): Subscription {
    return this._events.subscribe(listener);
  }

  public isOpen(): boolean {
    return this._open();
  }

  public activeTab(): string {
    return this._activeTab();
  }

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
