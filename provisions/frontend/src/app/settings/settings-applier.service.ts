import { inject, Injectable, NgZone, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { SettingChange, SettingsStore } from './settings.store';

/**
 * Applies the settings that belong to the page itself, not to a game system: full screen. Volumes and resolution are
 * applied by the sound system and the farm view, which listen to `SettingsStore` too.
 */
@Injectable({ providedIn: 'root' })
export class SettingsApplier implements OnDestroy {
  private readonly _settings = inject(SettingsStore);
  private readonly _zone = inject(NgZone);
  private _subscription: Subscription | null = null;

  /** Reports a refusal of the browser (no full screen without a click, or not allowed); the panel shows a message. */
  public onFullscreenRefused: (() => void) | null = null;

  /** Starts listening; safe to call twice. */
  public start(): void {
    if (this._subscription) return;
    this._subscription = this._settings.changes$.subscribe((change) => this._apply(change));
    document.addEventListener('fullscreenchange', this._onFullscreenChange);
  }

  public stop(): void {
    this._subscription?.unsubscribe();
    this._subscription = null;
    document.removeEventListener('fullscreenchange', this._onFullscreenChange);
  }

  public ngOnDestroy(): void {
    this.stop();
  }

  private _apply({ id, value }: SettingChange): void {
    if (id !== 'displayMode') return;
    const wantsFullscreen = value === 'fullscreen';
    if (wantsFullscreen === !!document.fullscreenElement) return;
    // Called from the click on "Apply", so the browser accepts it as a user action.
    const request = wantsFullscreen ? document.documentElement.requestFullscreen?.() : document.exitFullscreen?.();
    request?.catch(() => {
      this._settings.sync('displayMode', document.fullscreenElement ? 'fullscreen' : 'windowed');
      this._zone.run(() => this.onFullscreenRefused?.());
    });
  }

  /** The player left (or entered) full screen with the browser's own key: the setting follows. */
  private readonly _onFullscreenChange = (): void => {
    this._settings.sync('displayMode', document.fullscreenElement ? 'fullscreen' : 'windowed');
  };
}
