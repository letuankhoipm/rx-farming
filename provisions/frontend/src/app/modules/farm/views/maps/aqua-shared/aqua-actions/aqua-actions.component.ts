import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { I18nService } from '@settings/index';
import { RegionView } from '@state/index';
import { formatDuration } from '../aqua-format';

interface WaterChip {
  text: string;
  good: boolean;
}

/** The bar at the bottom of a region screen: how the water is, the storm, and the actions on every plot at once. */
@Component({
  selector: 'app-aqua-actions',
  templateUrl: './aqua-actions.component.html',
  styleUrls: ['./aqua-actions.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AquaActionsComponent {
  @Input({ required: true }) region!: RegionView;

  @Output() readonly feedAll = new EventEmitter<void>();
  @Output() readonly maintainAll = new EventEmitter<void>();
  @Output() readonly harvestAll = new EventEmitter<void>();

  constructor(public readonly i18n: I18nService) {}

  public get chips(): WaterChip[] {
    const region = this.region;
    const chips: WaterChip[] = [];
    if (region.water) {
      chips.push({ text: this.i18n.t('water.oxygen', { n: Math.round(region.water.oxygen) }), good: region.water.oxygen >= 60 });
      chips.push({ text: this.i18n.t('water.clean', { n: Math.round(region.water.cleanliness) }), good: region.water.cleanliness >= 60 });
    }
    if (region.salinity !== null) {
      const n = region.salinity.toFixed(1);
      chips.push({ text: this.i18n.t(region.salinityGood ? 'water.salinityGood' : 'water.salinityBad', { n }), good: region.salinityGood });
    }
    if (region.load.crowd > 0) chips.push({ text: this.i18n.t('water.crowded'), good: false });
    if (region.config.storm) chips.push({ text: this.stormText, good: region.storm === 'calm' });
    else if (region.config.kind === 'sea') chips.push({ text: this.i18n.t('water.calm'), good: true });
    return chips;
  }

  public get stormText(): string {
    const time = formatDuration(this.region.stormInMs ?? 0);
    if (this.region.storm === 'storm') return this.i18n.t('storm.raging', { time });
    return this.region.storm === 'warning' ? this.i18n.t('storm.warning', { time }) : this.i18n.t('storm.calm');
  }
}
