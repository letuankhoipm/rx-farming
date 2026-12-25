import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { SpeciesLook } from '@aquaculture/index';
import { I18nService, TranslationKey } from '@settings/index';
import { PlotView } from '@state/index';
import { localText } from '../aqua-format';
import { PlotPulse } from '../aqua-region-page';

interface Creature {
  x: number;
  y: number;
  delay: number;
}

/** Where the animals sit in the plot, in % of its picture; the first `n` of each look are drawn. */
const PLACES: Readonly<Record<SpeciesLook, readonly Creature[]>> = {
  fish: [
    { x: 18, y: 28, delay: 0 },
    { x: 52, y: 52, delay: 1.3 },
    { x: 28, y: 70, delay: 0.6 },
    { x: 62, y: 24, delay: 2.1 },
  ],
  shrimp: [
    { x: 20, y: 30, delay: 0 },
    { x: 60, y: 40, delay: 0.8 },
    { x: 34, y: 66, delay: 1.6 },
    { x: 70, y: 70, delay: 0.4 },
  ],
  oyster: [
    { x: 16, y: 34, delay: 0 },
    { x: 40, y: 34, delay: 0.5 },
    { x: 64, y: 34, delay: 1 },
    { x: 28, y: 66, delay: 1.5 },
    { x: 52, y: 66, delay: 2 },
  ],
  pearl: [
    { x: 20, y: 36, delay: 0 },
    { x: 56, y: 36, delay: 0.7 },
    { x: 38, y: 68, delay: 1.4 },
  ],
  seaweed: [
    { x: 14, y: 18, delay: 0 },
    { x: 34, y: 18, delay: 0.6 },
    { x: 54, y: 18, delay: 1.2 },
    { x: 74, y: 18, delay: 1.8 },
  ],
};

const STATUS_KEYS: Readonly<Record<PlotView['status'], TranslationKey>> = {
  locked: 'plot.locked',
  empty: 'plot.empty',
  growing: 'plot.growing',
  hungry: 'plot.hungry',
  sick: 'plot.sick',
  ready: 'plot.ready',
};

/**
 * One plot of a water region: its frame (net, cage, rack or line), the animals in it, which grow with it, and a card
 * with its name, its state and its growth. Pressing it picks it. Display only: the page runs the actions.
 */
@Component({
  selector: 'app-aqua-plot',
  templateUrl: './aqua-plot.component.html',
  styleUrls: ['./aqua-plot.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AquaPlotComponent {
  @Input({ required: true }) view!: PlotView;
  @Input() selected = false;
  /** The latest harvest of this plot, shown as a rising "+N". */
  @Input() gain: PlotPulse | null = null;
  /** The latest feeding of this plot, shown as falling food. */
  @Input() feed: PlotPulse | null = null;

  @Output() readonly picked = new EventEmitter<void>();

  constructor(public readonly i18n: I18nService) {}

  public get pct(): number {
    return Math.floor(this.view.growth * 100);
  }

  public get title(): string {
    return this.view.species ? localText(this.view.species.name, this.i18n) : this.i18n.t(`plot.kind.${this.view.kind}` as TranslationKey);
  }

  public get statusText(): string {
    return this.i18n.t(STATUS_KEYS[this.view.status], { pct: this.pct });
  }

  public get label(): string {
    const reinforced = this.view.reinforced ? ` · ${this.i18n.t('plot.reinforced')}` : '';
    return `${this.title}: ${this.statusText}${reinforced}`;
  }

  /** The animals drawn: none in an empty plot, more as they grow. */
  public get creatures(): readonly Creature[] {
    const species = this.view.species;
    if (!species) return [];
    const places = PLACES[species.look];
    return places.slice(0, Math.max(2, Math.ceil(places.length * (0.4 + 0.6 * this.view.growth))));
  }

  /** Size of the animals: half grown at stocking, full when ready. */
  public get scale(): number {
    return 0.55 + 0.45 * this.view.growth;
  }
}
