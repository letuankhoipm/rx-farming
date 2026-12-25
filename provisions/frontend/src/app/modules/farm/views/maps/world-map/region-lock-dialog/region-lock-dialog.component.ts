import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { I18nService } from '@settings/index';
import { RegionView } from '@state/index';
import { formatCoins, localText } from '../../aqua-shared/aqua-format';

/** What a locked region takes (level and coins) and how far the player is; Unlock is pressed once both are met. */
@Component({
  selector: 'app-region-lock-dialog',
  templateUrl: './region-lock-dialog.component.html',
  styleUrls: ['./region-lock-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class RegionLockDialogComponent {
  @Input() open = false;
  @Input({ required: true }) region!: RegionView;
  @Input() level = 1;
  @Input() coins = 0;

  @Output() readonly unlock = new EventEmitter<void>();
  @Output() readonly closed = new EventEmitter<void>();

  constructor(public readonly i18n: I18nService) {}

  public get name(): string {
    return localText(this.region.config.name, this.i18n);
  }

  public get ready(): boolean {
    const unlock = this.region.access.unlock;
    return !!unlock && unlock.levelOk && unlock.coinsOk;
  }

  /** Share of a requirement met, 0..100. */
  public share(have: number, need: number): number {
    return need <= 0 ? 100 : Math.min(100, Math.floor((have / need) * 100));
  }

  public format(n: number): string {
    return formatCoins(n, this.i18n);
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.closed.emit();
  }
}
