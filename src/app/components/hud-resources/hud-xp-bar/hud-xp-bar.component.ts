import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { formatNumber, formatShortNumber, percentOf } from '@core/functions/number.func';

/** Progress to the next level; full and labelled MAX when there is none (`xpToNext` is 0). */
@Component({
  selector: 'app-hud-xp-bar',
  templateUrl: './hud-xp-bar.component.html',
  styleUrls: ['./hud-xp-bar.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  host: {
    role: 'progressbar',
    'aria-label': 'Experience',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    '[attr.aria-valuenow]': 'roundedPercent',
    '[attr.aria-valuetext]': 'label',
    '[attr.title]': 'label',
  },
})
export class HudXpBarComponent {
  @Input({ required: true }) xp!: number;
  @Input({ required: true }) xpToNext!: number;

  public get isMaxLevel(): boolean {
    return this.xpToNext === 0;
  }

  public get percent(): number {
    return this.isMaxLevel ? 100 : percentOf(this.xp, this.xpToNext);
  }

  public get roundedPercent(): number {
    return Math.round(this.percent);
  }

  public get text(): string {
    return this._progress(formatShortNumber);
  }

  public get label(): string {
    return this.isMaxLevel ? 'MAX' : `${this._progress(formatNumber)} XP`;
  }

  private _progress(format: (value: number) => string): string {
    return `${format(this.xp)} / ${format(this.xpToNext)}`;
  }
}
