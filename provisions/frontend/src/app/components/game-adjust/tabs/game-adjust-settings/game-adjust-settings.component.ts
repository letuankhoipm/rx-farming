import { ChangeDetectionStrategy, Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LOGIN_URL } from '@modules/game/game-core/player.guard';
import {
  I18nService,
  SelectOption,
  SETTING_DEFINITIONS,
  SettingId,
  SettingsApplier,
  SettingsStore,
} from '@settings/index';
import { FarmSaveService, SessionStore, ShopSaveService } from '@state/index';

/** The settings tab. It draws `SETTING_DEFINITIONS`, so a new option needs no change here. */
@Component({
  selector: 'app-game-adjust-settings',
  templateUrl: './game-adjust-settings.component.html',
  styleUrls: ['./game-adjust-settings.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class GameAdjustSettingsComponent implements OnInit, OnDestroy {
  public readonly settings = inject(SettingsStore);
  public readonly i18n = inject(I18nService);
  private readonly _applier = inject(SettingsApplier);
  public readonly session = inject(SessionStore);
  private readonly _router = inject(Router);
  // The saves of the running game; absent when the tab is shown outside a game.
  private readonly _farmSave = inject(FarmSaveService, { optional: true });
  private readonly _shopSave = inject(ShopSaveService, { optional: true });

  public readonly definitions = SETTING_DEFINITIONS;
  /** The browser refused full screen. */
  public readonly fullscreenRefused = signal(false);
  public readonly signingOut = signal(false);

  public ngOnInit(): void {
    this._applier.onFullscreenRefused = () => this.fullscreenRefused.set(true);
  }

  public ngOnDestroy(): void {
    this._applier.onFullscreenRefused = null;
  }

  public inputId(id: SettingId): string {
    return `rxf-setting-${id}`;
  }

  public onSlide(id: SettingId, event: Event): void {
    this.settings.set(id, Number((event.target as HTMLInputElement).value));
  }

  public onSelect(id: SettingId, event: Event): void {
    this.settings.set(id, (event.target as HTMLSelectElement).value);
  }

  public optionLabel(option: SelectOption): string {
    return option.labelKey ? this.i18n.t(option.labelKey) : (option.label ?? option.value);
  }

  public apply(): void {
    this.fullscreenRefused.set(false);
    this.settings.apply();
  }

  /** Writes the changes still waiting, sends them to the cloud, then ends the session (edge case 14). */
  public async signOut(): Promise<void> {
    if (this.signingOut()) return;
    this.signingOut.set(true);
    this._farmSave?.saveNow();
    this._shopSave?.saveNow();
    await this.session.signOut();
    void this._router.navigateByUrl(LOGIN_URL);
  }

  public signIn(): void {
    void this._router.navigate([LOGIN_URL], { queryParams: { return: this._router.url } });
  }

  public reset(): void {
    this.fullscreenRefused.set(false);
    this.settings.resetToDefaults();
  }
}
