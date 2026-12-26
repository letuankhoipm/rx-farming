import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CropDefinition } from '@farming/index';
import { Localized } from '@state/shop/shop.types';
import { I18nService, TranslationKey } from '@settings/index';
import { buildCatalogue, CATALOGUE_TABS, CatalogueBook, CatalogueEntry, CatalogueGroup, CatalogueTab } from './catalogue-entry.func';

/** Below this width the book shows one page: the detail replaces the list. Same breakpoint as the SCSS. */
const ONE_PAGE_QUERY = '(max-width: 767.98px)';

/**
 * The catalogue: a read-only book of everything in the game (plants, items, weather, animals), written from the crop
 * registry, the shop catalogue and the rule configs. It changes no game state. The last tab, group and entry stay chosen
 * while the game runs, so reopening the book shows the same page.
 */
@Component({
  selector: 'app-catalogue',
  templateUrl: './catalogue.component.html',
  styleUrls: ['./catalogue.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class CatalogueComponent implements OnChanges {
  @Input() open = false;
  /** Every crop of the game, from the registry. */
  @Input() crops: readonly CropDefinition[] = [];

  @Output() readonly closed = new EventEmitter<void>();

  public readonly tabs = CATALOGUE_TABS;
  public book: CatalogueBook = buildCatalogue({ crops: [] });
  public activeTab: CatalogueTab = CATALOGUE_TABS[0];

  private readonly _groupOf: Partial<Record<CatalogueTab, string>> = {};
  private readonly _entryOf: Partial<Record<CatalogueTab, string>> = {};

  constructor(
    public readonly i18n: I18nService,
    private readonly _host: ElementRef<HTMLElement>,
  ) {}

  public ngOnChanges(changes: SimpleChanges): void {
    if (changes['crops']) this.book = buildCatalogue({ crops: this.crops });
  }

  /** The sub-tabs of the open tab. */
  public get groups(): readonly CatalogueGroup[] {
    return this.book[this.activeTab];
  }

  public get activeGroup(): CatalogueGroup | null {
    const id = this._groupOf[this.activeTab];
    return this.groups.find((group) => group.id === id) ?? this.groups[0] ?? null;
  }

  /** The entry read on the open tab, if it is still in the open group. */
  public get selected(): CatalogueEntry | null {
    const key = this._entryOf[this.activeTab];
    return this.activeGroup?.entries.find((entry) => entry.key === key) ?? null;
  }

  public selectTab(tab: CatalogueTab): void {
    this.activeTab = tab;
  }

  /** Another group shows another list, so the entry read before is put away. */
  public selectGroup(id: string): void {
    if (this.activeGroup?.id === id) return;
    this._groupOf[this.activeTab] = id;
    delete this._entryOf[this.activeTab];
  }

  /** Opens the detail page of an entry and moves the focus to its heading. */
  public openEntry(entry: CatalogueEntry): void {
    this._entryOf[this.activeTab] = entry.key;
    this._focusLater('#rxf-catalogue-detail-title');
  }

  /** Back to the list (the only page on a phone); the focus returns to the card that was open. */
  public back(): void {
    const key = this._entryOf[this.activeTab];
    delete this._entryOf[this.activeTab];
    if (key) this._focusLater(`[data-key="${key}"]`);
  }

  /** Escape on a phone's detail page goes back to the list first; otherwise it closes the book. */
  @HostListener('document:keydown.escape')
  public onEscape(): void {
    if (!this.open) return;
    if (this.selected && this.isOnePage()) this.back();
    else this.close();
  }

  public isOnePage(): boolean {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(ONE_PAGE_QUERY).matches;
  }

  public onTabKeydown(event: KeyboardEvent, index: number): void {
    this._moveTab(event, index, this.tabs.length, (target) => this.selectTab(this.tabs[target]));
  }

  public onGroupKeydown(event: KeyboardEvent, index: number): void {
    this._moveTab(event, index, this.groups.length, (target) => this.selectGroup(this.groups[target].id));
  }

  public text(value: Localized): string {
    return value[this.i18n.language] || value.en;
  }

  public tabLabel(tab: CatalogueTab): string {
    return this.i18n.t(`cat.tab.${tab}` as TranslationKey);
  }

  public intro(tab: CatalogueTab): string {
    return this.i18n.t(`cat.intro.${tab}` as TranslationKey);
  }

  public close(): void {
    this.closed.emit();
  }

  /** Left/Right move between tabs (wrapping), Home/End jump to the ends; the focus follows. */
  private _moveTab(event: KeyboardEvent, index: number, total: number, select: (target: number) => void): void {
    const last = total - 1;
    const target = { ArrowLeft: index === 0 ? last : index - 1, ArrowRight: index === last ? 0 : index + 1, Home: 0, End: last }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select(target);
    (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')[target]?.focus();
  }

  /** Focuses an element once the view shows it (after the change detection of the current event). */
  private _focusLater(selector: string): void {
    setTimeout(() => this._host.nativeElement.querySelector<HTMLElement>(selector)?.focus());
  }
}
