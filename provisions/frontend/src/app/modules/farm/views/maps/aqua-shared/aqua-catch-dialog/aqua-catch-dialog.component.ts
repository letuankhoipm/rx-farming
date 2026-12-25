import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { SpeciesConfig } from '@aquaculture/index';
import { I18nService } from '@settings/index';
import { formatCoins, localText } from '../aqua-format';

export interface CatchLine {
  species: SpeciesConfig;
  count: number;
}

/** The produce of a region waiting to be sold, one line per species, at the species' price. */
@Component({
  selector: 'app-aqua-catch-dialog',
  templateUrl: './aqua-catch-dialog.component.html',
  styleUrls: ['./aqua-catch-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AquaCatchDialogComponent {
  @Input() open = false;
  @Input() lines: readonly CatchLine[] = [];

  @Output() readonly sell = new EventEmitter<{ speciesId: string; quantity: number }>();
  @Output() readonly sellAll = new EventEmitter<void>();
  @Output() readonly closed = new EventEmitter<void>();

  constructor(public readonly i18n: I18nService) {}

  public get total(): number {
    return this.lines.reduce((sum, line) => sum + line.count * line.species.price, 0);
  }

  public name(species: SpeciesConfig): string {
    return localText(species.name, this.i18n);
  }

  public coins(n: number): string {
    return formatCoins(n, this.i18n);
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.closed.emit();
  }
}
