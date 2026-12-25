import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { LivestockSupply } from '@livestock/index';
import { I18nService } from '@settings/index';
import { AnimalOffer, PenDetailView } from '@state/index';
import { animalIcon, livestockCoins, livestockText } from '../livestock-format';

/**
 * Buy Animals: every species with what it costs, eats, makes and sells for. Choosing one puts the Buy Animals tool in
 * hand (each pen clicked gets one young animal); opened from a pen (`target`), it buys straight into that pen.
 */
@Component({
  selector: 'app-livestock-buy-dialog',
  templateUrl: './livestock-buy-dialog.component.html',
  styleUrls: ['./livestock-buy-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LivestockBuyDialogComponent implements OnChanges {
  @Input() open = false;
  @Input({ required: true }) offers: readonly AnimalOffer[] = [];
  @Input({ required: true }) supplies: readonly LivestockSupply[] = [];
  /** The pen to buy into straight away, or null to put the tool in hand. */
  @Input() target: PenDetailView | null = null;
  /** The species chosen last, picked again when the dialog opens. */
  @Input() speciesId: string | null = null;

  @Output() readonly choose = new EventEmitter<string>();
  @Output() readonly buyHere = new EventEmitter<string>();
  @Output() readonly closed = new EventEmitter<void>();

  public selectedId: string | null = null;

  constructor(public readonly i18n: I18nService) {}

  public ngOnChanges(changes: SimpleChanges): void {
    if (!(changes['open'] && this.open)) return;
    const fits = (offer: AnimalOffer) => !this.target || offer.species.pen === this.target.type.id;
    const last = this.offers.find((offer) => offer.species.id === this.speciesId && fits(offer));
    this.selectedId = (last ?? this.visible.find((offer) => offer.unlocked) ?? this.visible[0])?.species.id ?? null;
  }

  /** From a pen, only the species it houses. */
  public get visible(): readonly AnimalOffer[] {
    const target = this.target;
    return target ? this.offers.filter((offer) => offer.species.pen === target.type.id) : this.offers;
  }

  public get selected(): AnimalOffer | null {
    return this.visible.find((offer) => offer.species.id === this.selectedId) ?? null;
  }

  public get targetFull(): boolean {
    return !!this.target && this.target.pen.animals.length >= this.target.capacity;
  }

  public icon(offer: AnimalOffer): string {
    return animalIcon(offer.species);
  }

  public name(offer: AnimalOffer): string {
    return livestockText(offer.species.name, this.i18n);
  }

  public penName(offer: AnimalOffer): string {
    return offer.penType ? livestockText(offer.penType.name, this.i18n) : offer.species.pen;
  }

  public feedName(offer: AnimalOffer): string {
    const supply = this.supplies.find((entry) => entry.id === offer.species.feedType);
    return supply ? livestockText(supply.name, this.i18n) : offer.species.feedType;
  }

  public product(offer: AnimalOffer): string {
    const product = offer.species.product;
    if (!product) return this.i18n.t('livestock.buy.noProduct');
    return this.i18n.t('livestock.buy.product', { n: product.amount, name: livestockText(product.name, this.i18n), min: product.minutes, price: product.price });
  }

  public coins(n: number): string {
    return livestockCoins(n, this.i18n);
  }

  public confirm(): void {
    const offer = this.selected;
    if (offer?.unlocked) this.choose.emit(offer.species.id);
  }

  public buyInTarget(): void {
    const offer = this.selected;
    if (offer?.unlocked && !this.targetFull) this.buyHere.emit(offer.species.id);
  }

  public close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.close();
  }
}
