import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { SpeciesConfig } from '@aquaculture/index';
import { I18nService, TranslationKey } from '@settings/index';
import { PlotView, RegionView } from '@state/index';
import { formatCoins, localText } from '../aqua-format';

/**
 * The card of the plot picked: its state, its water and the actions it takes now (build, stock, feed, aerate or clean,
 * reinforce, harvest). Display only: each button tells the page, which runs the action and says how it went.
 */
@Component({
  selector: 'app-aqua-plot-panel',
  templateUrl: './aqua-plot-panel.component.html',
  styleUrls: ['./aqua-plot-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AquaPlotPanelComponent {
  @Input({ required: true }) view!: PlotView;
  @Input({ required: true }) region!: RegionView;

  @Output() readonly build = new EventEmitter<void>();
  @Output() readonly stock = new EventEmitter<string>();
  @Output() readonly feed = new EventEmitter<void>();
  @Output() readonly maintain = new EventEmitter<void>();
  @Output() readonly harvest = new EventEmitter<void>();
  @Output() readonly reinforce = new EventEmitter<void>();
  @Output() readonly closed = new EventEmitter<void>();

  constructor(public readonly i18n: I18nService) {}

  public get title(): string {
    return this.view.species ? localText(this.view.species.name, this.i18n) : this.i18n.t(`plot.kind.${this.view.kind}` as TranslationKey);
  }

  public get growing(): boolean {
    return this.view.status === 'growing' || this.view.status === 'hungry' || this.view.status === 'sick';
  }

  /** A storm is coming or raging and the plot is grown enough to take out early. */
  public get canHarvestEarly(): boolean {
    const storm = this.region.config.storm;
    return this.growing && !!storm && this.region.storm !== 'calm' && this.view.growth >= storm.earlyHarvestMin;
  }

  public get canReinforce(): boolean {
    return !!this.region.config.storm && this.view.species !== null && !this.view.reinforced && this.region.storm !== 'storm';
  }

  public coins(n: number): string {
    return formatCoins(n, this.i18n);
  }

  public speciesName(species: SpeciesConfig): string {
    return localText(species.name, this.i18n);
  }

  public get fedText(): string {
    if (this.view.fedForMs === null) return this.i18n.t('aqua.noFeed');
    return this.i18n.t('aqua.fedFor', { min: Math.ceil(this.view.fedForMs / 60_000) });
  }
}
