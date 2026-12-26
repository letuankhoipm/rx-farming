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
import type { TranslationKey } from '@settings/i18n/translations.en';
import { FarmSaveService, GoogleLinkNotice, SessionStore, ShopSaveService } from '@state/index';

/** The query the game comes back with from linking Google; `GameLayoutsComponent` reads it (RXF-020). */
export const GOOGLE_LINK_QUERY = 'link=google';

/** The settings text for Better Auth's `?error=` code of a failed link. */
export function googleLinkErrorKey(code: string): TranslationKey {
  switch (code) {
    case 'access_denied':
      return 'account.googleError.cancelled';
    case 'account_already_linked_to_different_user':
      return 'account.googleError.alreadyLinked';
    case 'email_does_not_match':
      return 'account.googleError.emailMismatch';
    case 'state_not_found':
    case 'state_mismatch':
      return 'account.googleError.expired';
    default:
      return 'account.googleError.failed';
  }
}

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
  public readonly linkingGoogle = signal(false);
  /** Starting the link failed before leaving the page. */
  public readonly linkStartFailed = signal(false);

  public ngOnInit(): void {
    this._applier.onFullscreenRefused = () => this.fullscreenRefused.set(true);
    if (this.session.user()) {
      void this.session.loadSignInOptions();
      void this.session.refreshGoogleLinked();
    }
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

  /** Leaves for Google, then comes back to this page, where the panel opens on this tab with the result. */
  public async linkGoogle(): Promise<void> {
    if (this.linkingGoogle()) return;
    this.linkingGoogle.set(true);
    this.linkStartFailed.set(false);
    this._farmSave?.saveNow();
    this._shopSave?.saveNow();
    const back = `${this._router.url.split('?')[0]}?${GOOGLE_LINK_QUERY}`;
    const outcome = await this.session.linkGoogle({ returnTo: back, errorTo: back });
    if (outcome.ok) return; // The page is leaving.
    this.linkStartFailed.set(true);
    this.linkingGoogle.set(false);
  }

  public linkNoticeText(notice: GoogleLinkNotice): string {
    return this.i18n.t(notice.ok ? 'account.googleLinkedNow' : googleLinkErrorKey(notice.code));
  }

  public signIn(): void {
    void this._router.navigate([LOGIN_URL], { queryParams: { return: this._router.url } });
  }

  public reset(): void {
    this.fullscreenRefused.set(false);
    this.settings.resetToDefaults();
  }
}
