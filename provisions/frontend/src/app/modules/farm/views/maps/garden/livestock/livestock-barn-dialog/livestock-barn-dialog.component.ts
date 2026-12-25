import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { I18nService, TranslationKey } from '@settings/index';
import { BarnLine, RecipeView } from '@state/index';
import { livestockCoins, livestockText } from '../livestock-format';

export type BarnTab = 'products' | 'supplies' | 'mill';

export interface BarnSale {
  itemId: string;
  quantity: number;
}

export interface FeedOrder {
  recipeId: string;
  itemId: string;
}

const TABS: readonly { id: BarnTab; labelKey: TranslationKey }[] = [
  { id: 'products', labelKey: 'livestock.barn.products' },
  { id: 'supplies', labelKey: 'livestock.barn.supplies' },
  { id: 'mill', labelKey: 'livestock.barn.mill' },
];

/**
 * The barn, the Inventory of the livestock: products collected (to sell), feed and medicine (to buy), and the feed mill,
 * where crops of the farm become feed.
 */
@Component({
  selector: 'app-livestock-barn-dialog',
  templateUrl: './livestock-barn-dialog.component.html',
  styleUrls: ['./livestock-barn-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LivestockBarnDialogComponent {
  @Input() open = false;
  @Input({ required: true }) lines: readonly BarnLine[] = [];
  @Input({ required: true }) recipes: readonly RecipeView[] = [];

  @Output() readonly sell = new EventEmitter<BarnSale>();
  @Output() readonly sellAll = new EventEmitter<void>();
  @Output() readonly buySupply = new EventEmitter<string>();
  @Output() readonly make = new EventEmitter<FeedOrder>();
  @Output() readonly closed = new EventEmitter<void>();

  public readonly tabs = TABS;
  public tab: BarnTab = 'products';

  constructor(public readonly i18n: I18nService) {}

  public get products(): BarnLine[] {
    return this.lines.filter((line) => line.kind === 'product');
  }

  public get supplies(): BarnLine[] {
    return this.lines.filter((line) => line.kind !== 'product');
  }

  /** Coins for every product in the barn. */
  public get productsValue(): number {
    return this.products.reduce((sum, line) => sum + line.count * line.price, 0);
  }

  public name(line: BarnLine | RecipeView['feed']): string {
    return livestockText(line.name, this.i18n);
  }

  public coins(n: number): string {
    return livestockCoins(n, this.i18n);
  }

  public owned(recipe: RecipeView): number {
    return this.lines.find((line) => line.itemId === recipe.feed.id)?.count ?? 0;
  }

  public onTabKeydown(event: KeyboardEvent, index: number): void {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = this.tabs[(index + step + this.tabs.length) % this.tabs.length];
    this.tab = next.id;
    (event.target as HTMLElement).parentElement?.querySelector<HTMLElement>(`#rxf-ls-barn-tab-${next.id}`)?.focus();
  }

  public close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.close();
  }
}
