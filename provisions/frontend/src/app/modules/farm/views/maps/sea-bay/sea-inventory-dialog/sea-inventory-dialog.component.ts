import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { AquaStoreView, SeafoodSpecies, SupplyConfig, SupplyKind } from '@aquaculture/index';
import { I18nService, TranslationKey } from '@settings/index';
import { SpeciesOffer, SupplyStock, TankView } from '@state/index';
import { localText } from '../../aqua-shared/aqua-format';
import { seafoodIcon } from '../../aqua-shared/art/seafood-painter';

export type InventoryTab = 'juveniles' | SupplyKind | 'products';

const TABS: readonly { id: InventoryTab; labelKey: TranslationKey }[] = [
  { id: 'juveniles', labelKey: 'sea.inv.juveniles' },
  { id: 'feed', labelKey: 'sea.inv.feed' },
  { id: 'medicine', labelKey: 'sea.inv.medicine' },
  { id: 'equipment', labelKey: 'sea.inv.equipment' },
  { id: 'products', labelKey: 'sea.inv.products' },
];

const SUPPLY_ICONS: Record<string, string> = {
  feed: '/assets/icons/sea/tool-feed.svg',
  medicine: '/assets/icons/sea/care-treat.svg',
  shelter: '/assets/icons/sea/care-shelter.svg',
  aerator: '/assets/icons/sea/care-aerator.svg',
};

/**
 * The Sea bay inventory: juveniles, feed, medicine and equipment, each with what the player owns, and the products
 * waiting in the holding tank. Goods are bought, and sold, in the Aqua Store, which it opens on the matching tab.
 */
@Component({
  selector: 'app-sea-inventory-dialog',
  templateUrl: './sea-inventory-dialog.component.html',
  styleUrls: ['./sea-inventory-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SeaInventoryDialogComponent implements OnChanges {
  @Input() open = false;
  @Input({ required: true }) offers: readonly SpeciesOffer[] = [];
  @Input({ required: true }) supplies: readonly SupplyStock[] = [];
  @Input({ required: true }) tank!: TankView;

  @Output() readonly openStore = new EventEmitter<AquaStoreView>();
  @Output() readonly openTank = new EventEmitter<void>();
  @Output() readonly closed = new EventEmitter<void>();

  public readonly tabs = TABS;
  public active: InventoryTab = 'juveniles';

  constructor(public readonly i18n: I18nService) {}

  public ngOnChanges(changes: SimpleChanges): void {
    if (changes['open'] && this.open) this.active = 'juveniles';
  }

  /** Juveniles of the species unlocked, and of any other the player still owns. */
  public get juveniles(): SpeciesOffer[] {
    return this.offers.filter((offer) => offer.unlocked || offer.owned > 0);
  }

  /** The supplies of a supply tab; none for the others. */
  public suppliesOf(tab: InventoryTab): SupplyStock[] {
    return this.supplies.filter((entry) => entry.supply.kind === tab);
  }

  public countOf(tab: InventoryTab): number {
    if (tab === 'juveniles') return this.offers.reduce((sum, offer) => sum + offer.owned, 0);
    if (tab === 'products') return this.tank.used;
    return this.suppliesOf(tab).reduce((sum, entry) => sum + entry.owned, 0);
  }

  public name(text: { en: string; vi: string }): string {
    return localText(text, this.i18n);
  }

  public icon(species: SeafoodSpecies): string {
    return seafoodIcon(species);
  }

  public supplyIcon(supply: SupplyConfig): string {
    return SUPPLY_ICONS[supply.effect ?? supply.kind] ?? SUPPLY_ICONS['feed'];
  }

  /** The tab of the Aqua Store for the tab open here: products are sold there. */
  public get storeView(): AquaStoreView {
    return this.active === 'products' ? 'sell' : this.active;
  }

  /** What a supply is for. */
  public use(supply: SupplyConfig): string {
    if (supply.kind === 'medicine') return this.i18n.t('sea.inv.heal', { n: supply.heal ?? 0 });
    if (supply.effect) return this.i18n.t(supply.effect === 'shelter' ? 'sea.inv.shelter' : 'sea.inv.aerator');
    const eaters = this.offers.filter((offer) => offer.species.feedType === supply.id && offer.unlocked).map((offer) => this.name(offer.species.name));
    return eaters.length > 0 ? this.i18n.t('sea.inv.feedFor', { names: eaters.join(', ') }) : '';
  }

  public select(tab: InventoryTab): void {
    this.active = tab;
  }

  public onTabKeydown(event: KeyboardEvent, index: number): void {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(index + step + TABS.length) % TABS.length];
    this.select(next.id);
    (event.target as HTMLElement).parentElement?.querySelector<HTMLElement>(`#rxf-sea-inv-tab-${next.id}`)?.focus();
  }

  public close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.close();
  }
}
