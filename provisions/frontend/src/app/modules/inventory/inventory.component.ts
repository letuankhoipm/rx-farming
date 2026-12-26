import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { I18nService, TranslationKey } from '@settings/index';
import { SUPPLY_TABS, SupplyGroup, SupplyItem, SupplyTab } from '@state/shop/inventory-item.func';

/**
 * The inventory: the fertilizer and pesticide bought in the shop, in the same tabs as the shop, each with the units in
 * stock. Picking one asks for it to be taken in hand (`supplySelected`), which turns the pointer into its picture. Changes
 * no game state itself.
 */
@Component({
  selector: 'app-inventory',
  templateUrl: './inventory.component.html',
  styleUrls: ['./inventory.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class InventoryComponent implements OnChanges {
  @Input() open = false;
  /** One group per tab, both always present. */
  @Input() groups: readonly SupplyGroup[] = SUPPLY_TABS.map((id) => ({ id, items: [] }));
  /** The supply in hand, marked in the grid. */
  @Input() heldItemId: string | null = null;

  @Output() readonly closed = new EventEmitter<void>();
  @Output() readonly supplySelected = new EventEmitter<SupplyItem>();

  public activeTab: SupplyTab = SUPPLY_TABS[0];

  constructor(public readonly i18n: I18nService) {}

  public get activeGroup(): SupplyGroup | null {
    return this.groups.find((group) => group.id === this.activeTab) ?? this.groups[0] ?? null;
  }

  /** Opens on the tab of the supply in hand, else on the first tab. */
  public ngOnChanges(changes: SimpleChanges): void {
    if (!changes['open'] || !this.open) return;
    const held = this.groups.find((group) => group.items.some((item) => item.itemId === this.heldItemId));
    this.activeTab = held?.id ?? SUPPLY_TABS[0];
  }

  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (this.open) this.close();
  }

  public selectTab(tab: SupplyTab): void {
    this.activeTab = tab;
  }

  /** Left/Right move between tabs (wrapping), Home/End jump to the ends. */
  public onTabKeydown(event: KeyboardEvent, index: number): void {
    const last = this.groups.length - 1;
    const target = { ArrowLeft: index === 0 ? last : index - 1, ArrowRight: index === last ? 0 : index + 1, Home: 0, End: last }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.selectTab(this.groups[target].id);
    (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')[target]?.focus();
  }

  public tabLabel(tab: SupplyTab): string {
    return this.i18n.t(`inv.tab.${tab}` as TranslationKey);
  }

  public emptyText(tab: SupplyTab): string {
    return this.i18n.t(`inv.empty.${tab}` as TranslationKey);
  }

  /** Units in stock over the tab, for its badge. */
  public unitsOf(group: SupplyGroup): number {
    return group.items.reduce((sum, item) => sum + item.count, 0);
  }

  public nameOf(item: SupplyItem): string {
    return item.name[this.i18n.language] || item.name.en;
  }

  public effectOf(item: SupplyItem): string {
    return item.effect[this.i18n.language] || item.effect.en;
  }

  public select(item: SupplyItem): void {
    this.supplySelected.emit(item);
  }

  public close(): void {
    this.closed.emit();
  }
}
