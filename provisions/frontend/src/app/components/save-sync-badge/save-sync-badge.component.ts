import { ChangeDetectionStrategy, Component, EventEmitter, inject, Input, Output } from '@angular/core';
import { I18nService, TranslationKey } from '@settings/index';
import { CloudSyncStatus } from '@state/index';

/** What the badge shows: the cloud sync, or a guest whose farm stays on the device. */
export type SaveBadgeState = CloudSyncStatus | 'guest';

export type SaveBadgeAction = 'reload' | 'signIn';

const LABELS: Readonly<Record<Exclude<SaveBadgeState, 'off'>, TranslationKey>> = {
  saved: 'sync.saved',
  saving: 'sync.saving',
  offline: 'sync.offline',
  conflict: 'sync.conflict',
  signedOut: 'sync.signedOut',
  error: 'sync.error',
  guest: 'sync.guest',
};

/**
 * HUD at the bottom left: where the farm is saved (RXF-012). Display only; its one button asks the layout to reload
 * (after a conflict) or to sign in (a guest, or a lost session).
 */
@Component({
  selector: 'app-save-sync-badge',
  templateUrl: './save-sync-badge.component.html',
  styleUrls: ['./save-sync-badge.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SaveSyncBadgeComponent {
  public readonly i18n = inject(I18nService);

  @Input() public state: SaveBadgeState = 'off';
  @Output() public readonly action = new EventEmitter<SaveBadgeAction>();

  public get label(): string {
    return this.state === 'off' ? '' : this.i18n.t(LABELS[this.state]);
  }

  public get button(): { action: SaveBadgeAction; label: string } | null {
    if (this.state === 'conflict') return { action: 'reload', label: this.i18n.t('sync.reload') };
    if (this.state === 'signedOut' || this.state === 'guest') return { action: 'signIn', label: this.i18n.t('sync.signIn') };
    return null;
  }
}
