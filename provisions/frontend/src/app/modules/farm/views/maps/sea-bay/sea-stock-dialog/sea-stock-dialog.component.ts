import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { SeafoodCategory, SeaFarmConfig } from '@aquaculture/index';
import { I18nService, TranslationKey } from '@settings/index';
import { SpeciesOffer } from '@state/index';
import { formatCoins, localText } from '../../aqua-shared/aqua-format';
import { seafoodIcon } from '../../aqua-shared/art/seafood-painter';

export interface StockChoice {
  speciesId: string;
  count: number;
}

const CATEGORIES: readonly { id: SeafoodCategory; labelKey: TranslationKey }[] = [
  { id: 'crustacean', labelKey: 'sea.cat.crustacean' },
  { id: 'fish', labelKey: 'sea.cat.fish' },
  { id: 'cephalopod', labelKey: 'sea.cat.cephalopod' },
  { id: 'shellfish', labelKey: 'sea.cat.shellfish' },
];

/**
 * The Seed Stock dialog: species by group, as the seed picker shows seeds, with what each costs, eats and pays, a pack to
 * buy, and how many juveniles go into each tile. Choosing puts the Seed Stock tool in hand, or stocks the tile it was
 * opened from (`target`).
 */
@Component({
  selector: 'app-sea-stock-dialog',
  templateUrl: './sea-stock-dialog.component.html',
  styleUrls: ['./sea-stock-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeaStockDialogComponent implements OnChanges {
  @Input() open = false;
  @Input({ required: true }) offers: readonly SpeciesOffer[] = [];
  @Input({ required: true }) config!: SeaFarmConfig;
  /** The tile to stock straight away, or null to put the tool in hand. */
  @Input() target: number | null = null;
  /** The species chosen last, picked again when the dialog opens. */
  @Input() speciesId: string | null = null;
  @Input() count = 0;

  @Output() readonly buy = new EventEmitter<string>();
  @Output() readonly choose = new EventEmitter<StockChoice>();
  @Output() readonly closed = new EventEmitter<void>();

  public activeCategory: SeafoodCategory = 'crustacean';
  public selectedId: string | null = null;
  public perTile = 1;

  constructor(public readonly i18n: I18nService) {}

  public get groups() {
    return CATEGORIES.map((category) => ({ ...category, items: this.offers.filter((offer) => offer.species.category === category.id) })).filter(
      (group) => group.items.length > 0,
    );
  }

  public get activeGroup() {
    const groups = this.groups;
    return groups.find((group) => group.id === this.activeCategory) ?? groups[0] ?? null;
  }

  public get selected(): SpeciesOffer | null {
    return this.offers.find((offer) => offer.species.id === this.selectedId) ?? null;
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (changes['open'] && this.open) {
      const chosen = this.offers.find((offer) => offer.species.id === this.speciesId);
      if (chosen) {
        this.activeCategory = chosen.species.category;
        this.select(chosen, this.count);
      } else {
        this.selectedId = null;
      }
    }
  }

  public name(offer: SpeciesOffer): string {
    return localText(offer.species.name, this.i18n);
  }

  public icon(offer: SpeciesOffer): string {
    return seafoodIcon(offer.species);
  }

  public coins(n: number): string {
    return formatCoins(n, this.i18n);
  }

  public selectGroup(id: SeafoodCategory): void {
    this.activeCategory = id;
  }

  public onTabKeydown(event: KeyboardEvent, index: number): void {
    const groups = this.groups;
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = groups[(index + step + groups.length) % groups.length];
    this.selectGroup(next.id);
    (event.target as HTMLElement).parentElement?.querySelector<HTMLElement>(`#rxf-sea-stock-tab-${next.id}`)?.focus();
  }

  public select(offer: SpeciesOffer, count = 0): void {
    this.selectedId = offer.species.id;
    // A full tile by default, or the juveniles owned when they are fewer.
    const fill = offer.owned > 0 ? Math.min(offer.owned, offer.maxStock) : offer.species.maxDensity;
    this.perTile = this._clamp(count > 0 ? count : Math.min(fill, offer.species.maxDensity), offer);
  }

  public step(by: number): void {
    const offer = this.selected;
    if (offer) this.perTile = this._clamp(this.perTile + by, offer);
  }

  public setCount(value: string): void {
    const offer = this.selected;
    if (offer) this.perTile = this._clamp(Number(value) || 1, offer);
  }

  public feedName(offer: SpeciesOffer): string | null {
    const supply = this.config.supplies.find((entry) => entry.id === offer.species.feedType);
    return supply ? localText(supply.name, this.i18n) : null;
  }

  public confirm(): void {
    const offer = this.selected;
    if (offer?.unlocked) this.choose.emit({ speciesId: offer.species.id, count: this.perTile });
  }

  public close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.close();
  }

  private _clamp(n: number, offer: SpeciesOffer): number {
    return Math.max(1, Math.min(offer.maxStock, Math.floor(n)));
  }
}
