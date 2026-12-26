import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { I18nService } from '@settings/i18n.service';
import { buildSellAllQuote, isBulkSale, SellAllQuote, SellRequest, WarehouseBulkSale, WarehouseGain, WarehouseItem, WarehouseSale } from '@state/warehouse/warehouse-item.func';

export type { SellRequest } from '@state/warehouse/warehouse-item.func';

/** Most entries in one column of the harvest note. */
export const GAIN_COLUMN_SIZE = 6;

/**
 * The warehouse: a dialog with the produce in stock, where produce sells for denarii, and a short "+N" note after each
 * harvest. Changes no game state itself: a sale goes out as `sell` and comes back through `items`, `silver` and `sale`.
 * "Select all" picks the whole stock; "Sell all" then shows every line for review, and only the player's confirmation
 * sends it out as `sellAll`.
 */
@Component({
  selector: 'app-warehouse',
  templateUrl: './warehouse.component.html',
  styleUrls: ['./warehouse.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class WarehouseComponent implements OnChanges {
  @Input() open = false;
  @Input() items: readonly WarehouseItem[] = [];
  /** The latest harvest; each new one replaces the note on screen. */
  @Input() gain: WarehouseGain | null = null;
  /** Denarii in the purse. */
  @Input() silver = 0;
  /** The latest sale that went through; shown only when it happened while the dialog is open. */
  @Input() sale: WarehouseSale | WarehouseBulkSale | null = null;

  @Output() readonly closed = new EventEmitter<void>();
  @Output() readonly sell = new EventEmitter<SellRequest>();
  /** The whole stock, as the player reviewed and confirmed it. */
  @Output() readonly sellAll = new EventEmitter<SellRequest[]>();

  /** The produce picked for sale. */
  public selectedId: string | null = null;
  /** The sale made since the dialog opened, for the status line. */
  public lastSale: WarehouseSale | WarehouseBulkSale | null = null;
  /** What "Sell all" will sell, frozen when the review opens so the player confirms exactly what they saw. */
  public review: SellAllQuote | null = null;
  private _quantity = 1;
  private _allSelected = false;

  constructor(public readonly i18n: I18nService) {}

  public get selected(): WarehouseItem | null {
    return this.items.find((item) => item.itemId === this.selectedId) ?? null;
  }

  /** How many to sell: never more than the stock, never less than 1. */
  public get quantity(): number {
    return Math.max(1, Math.min(this._quantity, this.selected?.count ?? 1));
  }

  public get total(): number {
    return (this.selected?.price ?? 0) * this.quantity;
  }

  /** "Select all" is ticked; it unticks itself once the stock is gone. */
  public get allSelected(): boolean {
    return this._allSelected && this.items.length > 0;
  }

  /** The whole stock as it is now, for the bar under the list. */
  public get quote(): SellAllQuote {
    return buildSellAllQuote(this.items);
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (changes['open'] && !this.open) this._reset();
    if (changes['sale'] && !changes['sale'].firstChange && this.open) this.lastSale = this.sale;
  }

  /** Escape closes the review first (the review handles that key itself), the warehouse only when no review is open. */
  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open && !this.review) this.close();
  }

  public isBulk(sale: WarehouseSale | WarehouseBulkSale): sale is WarehouseBulkSale {
    return isBulkSale(sale);
  }

  /** Rows of the harvest note: it fills a column of up to `GAIN_COLUMN_SIZE`, then starts the next. */
  public gainRows(count: number): string {
    return `repeat(${Math.max(1, Math.min(count, GAIN_COLUMN_SIZE))}, auto)`;
  }

  /** Picking one item leaves "select all". */
  public select(item: WarehouseItem): void {
    if (item.itemId === this.selectedId && !this._allSelected) return;
    this._allSelected = false;
    this.selectedId = item.itemId;
    this._quantity = 1;
  }

  public toggleAll(checked: boolean): void {
    this._allSelected = checked;
    this.selectedId = null;
    this._quantity = 1;
  }

  public step(delta: number): void {
    this._quantity = this.quantity + delta;
  }

  /** Sets the quantity of the picked item to its whole stock. */
  public takeAll(): void {
    this._quantity = this.selected?.count ?? 1;
  }

  /** Opens the review of "Sell all"; nothing is sold until the player confirms it. */
  public openReview(): void {
    if (this.allSelected) this.review = this.quote;
  }

  public cancelReview(): void {
    this.review = null;
  }

  public confirmSellAll(): void {
    const review = this.review;
    if (!review) return;
    this.sellAll.emit(review.lines.map(({ itemId, count }) => ({ itemId, quantity: count })));
    this.review = null;
    this._allSelected = false;
  }

  public confirmSell(): void {
    const item = this.selected;
    if (!item) return;
    this.sell.emit({ itemId: item.itemId, quantity: this.quantity });
    this._quantity = 1;
  }

  public money(amount: number): string {
    return `${amount.toLocaleString('en-US')} ${this.i18n.t('cur.silver')}`;
  }

  public close(): void {
    this.closed.emit();
  }

  private _reset(): void {
    this.selectedId = null;
    this.lastSale = null;
    this.review = null;
    this._quantity = 1;
    this._allSelected = false;
  }
}
