import { Component, OnDestroy, OnInit, ChangeDetectionStrategy, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { GAME_TITLE } from '@components/game-loading/game-loading.component';
import { PlayerHudService } from '@components/hud-resources/player-hud.service';
import { AdjustPanelStore, HotkeyStore, SettingsApplier } from '@settings/index';
import { FarmSaveService, FarmUiStore, GAME_STATE_PROVIDERS, GameSessionService, ShopSaveService } from '@state/index';

@Component({
    selector: 'app-game-layouts',
    templateUrl: './game-layouts.component.html',
    styleUrls: ['./game-layouts.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    providers: GAME_STATE_PROVIDERS,
    standalone: false
})
export class GameLayoutsComponent implements OnInit, OnDestroy {
  public readonly title = GAME_TITLE;
  /** The loading screen covers the game until the screen inside has what it draws with. */
  public readonly loadingVisible = signal(true);

  private _panelEvents: Subscription | null = null;

  constructor(
    public readonly playerHud: PlayerHudService,
    public readonly session: GameSessionService,
    private readonly _panel: AdjustPanelStore,
    private readonly _ui: FarmUiStore,
    private readonly _hotkeys: HotkeyStore,
    private readonly _applier: SettingsApplier,
    private readonly _save: FarmSaveService,
    private readonly _shopSave: ShopSaveService,
  ) { }

  ngOnInit(): void {
    this.session.start();
    // The farm was read from the save of this mode when it was created; from now on every change is kept.
    this._save.start();
    // Money, items and bought land come back after the farm, whose own starter seeds they replace.
    this._shopSave.start();
    this._applier.start();
    // The panel only says it opened or closed; the systems that care react here.
    this._panelEvents = this._panel.events$.subscribe(({ type }) => {
      const open = type === 'opened';
      this.session.setPaused(open);
      this._ui.setPanelOpen(open);
    });
    // Capture phase: this runs before the dialogs' own Escape handlers, so it sees the state as the key was pressed.
    document.addEventListener('keydown', this._onKeydown, true);
  }

  ngOnDestroy(): void {
    document.removeEventListener('keydown', this._onKeydown, true);
    this._panelEvents?.unsubscribe();
    this._save.stop();
    this._shopSave.stop();
    this._applier.stop();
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
