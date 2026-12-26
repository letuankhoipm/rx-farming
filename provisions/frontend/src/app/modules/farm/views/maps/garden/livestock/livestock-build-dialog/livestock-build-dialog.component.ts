import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { I18nService } from '@settings/index';
import { PenTypeOffer } from '@state/index';
import { AnimalFactory } from '@livestock/index';
import { livestockCoins, livestockText, penIcon } from '../livestock-format';

/** The pens that can be built, with their size, room and price. Choosing one puts the Build tool in hand. */
@Component({
  selector: 'app-livestock-build-dialog',
  templateUrl: './livestock-build-dialog.component.html',
  styleUrls: ['./livestock-build-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LivestockBuildDialogComponent implements OnChanges {
  @Input() open = false;
  @Input({ required: true }) offers: readonly PenTypeOffer[] = [];
  @Input({ required: true }) factory!: AnimalFactory;
  /** The pen type chosen last, picked again when the dialog opens. */
  @Input() typeId: string | null = null;

  @Output() readonly choose = new EventEmitter<string>();
  @Output() readonly closed = new EventEmitter<void>();

  public selectedId: string | null = null;

  constructor(public readonly i18n: I18nService) {}

  public ngOnChanges(changes: SimpleChanges): void {
    if (changes['open'] && this.open) this.selectedId = this.typeId ?? this.offers.find((offer) => offer.unlocked)?.type.id ?? null;
  }

  public get selected(): PenTypeOffer | null {
    return this.offers.find((offer) => offer.type.id === this.selectedId) ?? null;
  }

  public icon(offer: PenTypeOffer): string {
    return penIcon(offer.type);
  }

  public name(offer: PenTypeOffer): string {
    return livestockText(offer.type.name, this.i18n);
  }

  public coins(n: number): string {
    return livestockCoins(n, this.i18n);
  }

  /** The species a pen of this type houses. */
  public houses(offer: PenTypeOffer): string {
    return this.factory
      .speciesForPen(offer.type.id)
      .map((species) => livestockText(species.name, this.i18n))
      .join(', ');
  }

  public confirm(): void {
    const offer = this.selected;
    if (offer?.unlocked) this.choose.emit(offer.type.id);
  }

  public close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.close();
  }
}
