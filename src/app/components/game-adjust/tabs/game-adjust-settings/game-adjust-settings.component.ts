import { ChangeDetectionStrategy, Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import {
  I18nService,
  SelectOption,
  SETTING_DEFINITIONS,
  SettingId,
  SettingsApplier,
  SettingsStore,
} from '@settings/index';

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

  public readonly definitions = SETTING_DEFINITIONS;
  /** The browser refused full screen. */
  public readonly fullscreenRefused = signal(false);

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

  public reset(): void {
    this.fullscreenRefused.set(false);
    this.settings.resetToDefaults();
  }
}
