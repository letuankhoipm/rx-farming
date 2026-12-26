import { Location } from '@angular/common';
import { Component, OnDestroy, OnInit, ChangeDetectionStrategy, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { GAME_TITLE } from '@components/game-loading/game-loading.component';
import { PlayerHudService } from '@components/hud-resources/player-hud.service';
import { LevelUpNotice } from '@components/hud-level-up/hud-level-up.component';
import { SaveBadgeAction, SaveBadgeState } from '@components/save-sync-badge/save-sync-badge.component';
import { LOGIN_URL } from '@modules/game/game-core/player.guard';
import { AdjustPanelStore, HotkeyStore, SettingsApplier } from '@settings/index';
import {
  AquacultureStore,
  CloudSaveService,
  FarmSaveService,
  FarmUiStore,
  GAME_MODE,
  GAME_STATE_PROVIDERS,
  GameSessionService,
  LevelUnlockService,
  LOCAL_SAVE_LISTENER,
  PlayerStore,
  SeaFarmStore,
  LivestockStore,
  SessionStore,
  ShopSaveService,
} from '@state/index';

@Component({
    selector: 'app-game-layouts',
    templateUrl: './game-layouts.component.html',
    styleUrls: ['./game-layouts.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    // The local saves tell the cloud sync about each write; it uploads only the signed-in player's land.
    providers: [...GAME_STATE_PROVIDERS, { provide: LOCAL_SAVE_LISTENER, useExisting: CloudSaveService }],
    standalone: false
})
export class GameLayoutsComponent implements OnInit, OnDestroy {
  public readonly title = GAME_TITLE;
  /** The loading screen covers the game until the screen inside has what it draws with. */
  public readonly loadingVisible = signal(true);

  private _panelEvents: Subscription | null = null;
  private readonly _mode = inject(GAME_MODE);
  private readonly _cloud = inject(CloudSaveService);
  private readonly _sessionStore = inject(SessionStore);
  private readonly _router = inject(Router);
  private readonly _player = inject(PlayerStore);
  private readonly _unlocks = inject(LevelUnlockService);
  private readonly _location = inject(Location);

  /** The last level-up with what it opened, for the banner (RXF-019). */
  public readonly levelUp = computed<LevelUpNotice | null>(() => {
    const up = this._player.lastLevelUp();
    return up ? { id: up.id, level: up.to, unlocks: this._unlocks.between(up.from, up.to) } : null;
  });

  /** Where the farm is saved; only the player's land is synced, the demo farm shows nothing. */
  public readonly syncState = computed<SaveBadgeState>(() => {
    if (this._mode.id !== 'my-land') return 'off';
    if (this._sessionStore.guest()) return 'guest';
    return this._sessionStore.user() ? this._cloud.status() : 'off';
  });

  constructor(
    public readonly playerHud: PlayerHudService,
    public readonly session: GameSessionService,
    private readonly _panel: AdjustPanelStore,
    private readonly _ui: FarmUiStore,
    private readonly _hotkeys: HotkeyStore,
    private readonly _applier: SettingsApplier,
    private readonly _save: FarmSaveService,
    private readonly _shopSave: ShopSaveService,
    private readonly _aqua: AquacultureStore,
    private readonly _sea: SeaFarmStore,
    private readonly _livestock: LivestockStore,
  ) { }

  ngOnInit(): void {
    this.session.start();
    // The farm was read from the save of this mode when it was created; from now on every change is kept.
    this._save.start();
    // Money, items and bought land come back after the farm, whose own starter seeds they replace.
    this._shopSave.start();
    // Aquaculture runs on real time on every screen of the game; the save above brought it up to now.
    this._aqua.start();
    this._sea.start();
    this._livestock.start();
    // After the local saves, so that on `pagehide` they write first and the cloud sends what they wrote.
    this._cloud.start(this._mode.saveKey);
    this._applier.start();
    // The panel only says it opened or closed; the systems that care react here.
    this._panelEvents = this._panel.events$.subscribe(({ type }) => {
      const open = type === 'opened';
      this.session.setPaused(open);
      this._ui.setPanelOpen(open);
    });
    // Capture phase: this runs before the dialogs' own Escape handlers, so it sees the state as the key was pressed.
    document.addEventListener('keydown', this._onKeydown, true);
    this._takeGoogleLinkResult();
  }

  ngOnDestroy(): void {
    document.removeEventListener('keydown', this._onKeydown, true);
    this._panelEvents?.unsubscribe();
    this._save.stop();
    this._shopSave.stop();
    this._aqua.stop();
    this._sea.stop();
    this._livestock.stop();
    this._cloud.stop();
    this._applier.stop();
  }

  public onSyncAction(action: SaveBadgeAction): void {
    if (action === 'reload') window.location.reload();
    else void this._router.navigate([LOGIN_URL], { queryParams: { return: this._router.url } });
  }

  /**
   * Back from linking Google in the settings tab (RXF-020): `?link=google`, with `&error=<code>` when it failed. The
   * result goes to the session, the query leaves the address bar, and the panel opens on the settings tab to show it.
   */
  private _takeGoogleLinkResult(): void {
    const [path, query = ''] = this._location.path().split('?');
    const params = new URLSearchParams(query);
    if (params.get('link') !== 'google') return;
    this._sessionStore.noteGoogleLink(params.get('error'));
    for (const name of ['link', 'error', 'error_description']) params.delete(name);
    this._location.replaceState(path, params.toString());
    this._panel.open('settings');
  }

  /**
   * Esc opens the control panel, or closes it. It never opens over another popup (a dialog, a confirmation): that
   * popup gets the key and closes first. Putting the remove tool away also comes first.
   */
  private readonly _onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.repeat || this.loadingVisible()) return;
    // The hot key table is waiting for a key; Esc cancels that.
    if (this._hotkeys.rebinding()) return;
    if (this._panel.isOpen()) {
      this._panel.close();
    } else if (this._ui.shortcutsEnabled() && !this._ui.isRemoving()) {
      this._panel.open();
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };
}
