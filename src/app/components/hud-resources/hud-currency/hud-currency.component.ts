import { ChangeDetectionStrategy, Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { formatNumber, formatShortNumber } from '@core/functions/number.func';

/** Icon and amount of one currency. The amount bounces when it changes. */
@Component({
  selector: 'app-hud-currency',
  templateUrl: './hud-currency.component.html',
  styleUrls: ['./hud-currency.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  host: { role: 'img', '[attr.aria-label]': 'label', '[attr.title]': 'label' },
})
export class HudCurrencyComponent implements OnChanges {
  @Input({ required: true }) name!: string;
  @Input({ required: true }) icon!: string;
  @Input({ required: true }) amount!: number;

  /** How often the amount has changed since it was first shown. */
  public changes = 0;

  ngOnChanges({ amount }: SimpleChanges): void {
    if (amount && !amount.firstChange) this.changes++;
  }

  public get label(): string {
    return `${formatNumber(this.amount)} ${this.name}`;
  }

  public get shortAmount(): string {
    return formatShortNumber(this.amount);
  }
}
