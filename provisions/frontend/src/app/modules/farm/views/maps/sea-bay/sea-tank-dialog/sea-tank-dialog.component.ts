import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { SeaFarmConfig, SeafoodSpecies } from '@aquaculture/index';
import { I18nService } from '@settings/index';
import { TankLotView, TankView } from '@state/index';
import { formatCoins, localText } from '../../aqua-shared/aqua-format';
import { seafoodIcon } from '../../aqua-shared/art/seafood-painter';

/**
 * The holding tank: harvested seafood kept alive until it is sold. Each lot shows its grade and freshness, which drops
 * a little every minute and lowers the price; the tank has limited room, made bigger by upgrades.
 */
@Component({
  selector: 'app-sea-tank-dialog',
  templateUrl: './sea-tank-dialog.component.html',
  styleUrls: ['./sea-tank-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeaTankDialogComponent {
  @Input() open = false;
  @Input({ required: true }) tank!: TankView;
  @Input({ required: true }) config!: SeaFarmConfig;

  @Output() readonly sell = new EventEmitter<number>();
  @Output() readonly sellAll = new EventEmitter<void>();
  @Output() readonly upgrade = new EventEmitter<void>();
  @Output() readonly closed = new EventEmitter<void>();

  constructor(public readonly i18n: I18nService) {}

  public coins(n: number): string {
    return formatCoins(n, this.i18n);
  }

  public icon(species: SeafoodSpecies): string {
    return seafoodIcon(species);
  }

  public name(entry: TankLotView): string {
    return entry.species ? localText(entry.species.name, this.i18n) : entry.lot.speciesId;
  }

  public grade(entry: TankLotView): string {
    const grade = this.config.grades[entry.lot.grade];
    return grade ? localText(grade.name, this.i18n) : entry.lot.grade;
  }

  public freshness(entry: TankLotView): number {
    return Math.ceil(entry.lot.freshness);
  }

  public fill(): number {
    return this.tank.capacity > 0 ? Math.min(100, (this.tank.used / this.tank.capacity) * 100) : 0;
  }

  public close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.close();
  }
}
