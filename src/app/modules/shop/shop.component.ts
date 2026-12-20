import { ChangeDetectionStrategy, Component, computed, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output, signal, SimpleChanges, ViewChild } from '@angular/core';
import { isEditableTarget } from '@core/input/pan-controller.func';
import { HotkeyStore, I18nService, TranslationKey } from '@settings/index';
import { InventoryStore, PlayerStore, ShopStore } from '@state/index';
import { MAX_LINE_QTY, SEED_CATEGORIES, SHOP_CATALOG, TAB_ORDER, fertilizerItemId, matchesSearch, pesticideItemId, textOf } from './shop-catalog.func';
import { CheckoutError, SeedCategory, ShopCurrency, ShopItem, ShopLanguage, ShopTab } from '@interfaces/shop.types';

const CLOSE_MS = 160;
const TOAST_MS = 3500;
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

type Toast = { id: number; text: string; error: boolean };
type OwnedRow = { key: string; label: string; count: number };

/**
 * The shop dialog: four tabs (seeds, soil, fertilizer, pest control), one cart for all of them, and an inventory view.
 * Opens from the Store button or its key and closes with the same, with Esc, or with a click outside. It owns only what is
 * on screen (tab, search, quantities); money, cart and goods live in `ShopStore`.
 */
@Component({
  selector: 'app-shop',
  templateUrl: './shop.component.html',
  styleUrls: ['./shop.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ShopComponent implements OnChanges, OnDestroy {
  @Input() open = false;
  @Output() readonly closed = new EventEmitter<void>();

  @ViewChild('dialog') private readonly _dialog?: ElementRef<HTMLElement>;

  public readonly tabs = TAB_ORDER;
  public readonly categories = SEED_CATEGORIES;
  public readonly maxQty = MAX_LINE_QTY;

  public readonly tab = signal<ShopTab>('seeds');
  public readonly query = signal('');
  public readonly category = signal<SeedCategory | 'all'>('all');
  public readonly side = signal<'cart' | 'owned'>('cart');
  public readonly toast = signal<Toast | null>(null);
  /** The dialog is on screen: from opening until its closing animation ends. */
  public readonly shown = signal(false);
  public readonly closing = signal(false);
  private readonly _draft = signal<Readonly<Record<string, number>>>({});

  /** Items of the open tab, after the search and the group filter (seeds only). */
  public readonly visibleItems = computed(() => {
    const tab = this.tab();
    const items = this.shop.items().filter((item) => item.tab === tab);
    if (tab !== 'seeds') return items;
    const category = this.category();
    const query = this.query();
    return items.filter((item) => (category === 'all' || item.category === category) && matchesSearch(item, query));
  });

  public readonly owned = computed<{ title: TranslationKey; rows: OwnedRow[] }[]>(() => {
    const lang = this.language;
    const items = this.shop.items();
    const stock = new Map(this._inventory.entries());
    const rowsOf = (tab: ShopTab): OwnedRow[] =>
      items.filter((item) => item.itemId && (stock.get(item.itemId) ?? 0) > 0 && item.tab === tab).map((item) => ({ key: item.key, label: textOf(item.name, lang), count: stock.get(item.itemId as string) ?? 0 }));
    const soils = SHOP_CATALOG.soils.flatMap((soil) => {
      const count = this.shop.soilsOwned().get(soil.id) ?? 0;
      return count > 0 ? [{ key: `soil:${soil.id}`, label: textOf(soil.name, lang), count }] : [];
    });
    return [
      { title: 'shop.owned.land' as const, rows: soils },
      { title: 'shop.owned.seeds' as const, rows: rowsOf('seeds') },
      { title: 'shop.owned.fertilizer' as const, rows: rowsOf('fertilizer') },
      { title: 'shop.owned.pesticide' as const, rows: rowsOf('pesticide') },
    ].filter((section) => section.rows.length > 0);
  });

  private _timers: ReturnType<typeof setTimeout>[] = [];
  private _returnFocus: HTMLElement | null = null;
  private _toastId = 0;

  constructor(
    public readonly shop: ShopStore,
    public readonly player: PlayerStore,
    public readonly i18n: I18nService,
    private readonly _hotkeys: HotkeyStore,
    private readonly _inventory: InventoryStore,
  ) {}

  public get language(): ShopLanguage {
    return this.i18n.language;
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (!changes['open']) return;
    if (this.open) this._show();
    else this._hide();
  }

  public ngOnDestroy(): void {
    this._timers.forEach(clearTimeout);
  }

  /** Esc closes; so does the Store key (not while typing in a field). Reads the physical key, like the toolbar. */
  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    if (!this.open || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    } else if (!event.repeat && !event.shiftKey && !isEditableTarget(event.target) && this._hotkeys.actionFor(event.code) === 'tool.store') {
      event.preventDefault();
      this.close();
    }
  }

  /** Keeps Tab inside the dialog; Left/Right change tab whenever the keys are not moving a text cursor. */
  public onDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Tab') return this._trapTab(event);
    if ((event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') || isEditableTarget(event.target) || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    this.stepTab(event.key === 'ArrowRight' ? 1 : -1, true);
  }

  public stepTab(step: number, focus = false): void {
    const next = this.tabs[(this.tabs.indexOf(this.tab()) + step + this.tabs.length) % this.tabs.length];
    this.tab.set(next);
    if (focus) this._focusSoon(`#rxf-shop-tab-${next}`);
  }

  public selectTab(tab: ShopTab): void {
    this.tab.set(tab);
  }

  public close(): void {
    this.closed.emit();
  }

  public tabLabel(tab: ShopTab): string {
    return this.i18n.t(`shop.tab.${tab}` as TranslationKey);
  }

  public categoryLabel(category: SeedCategory | 'all'): string {
    return this.i18n.t(`shop.cat.${category}` as TranslationKey);
  }

  public nameOf(item: ShopItem): string {
    return textOf(item.name, this.language);
  }

  public currencyName(currency: ShopCurrency): string {
    return this.i18n.t(currency === 'gold' ? 'cur.gold' : 'cur.silver');
  }

  public money(amount: number, currency: ShopCurrency): string {
    return `${amount.toLocaleString('en-US')} ${this.currencyName(currency)}`;
  }

  public soilNames(item: ShopItem): string {
    const names = (item.soils ?? []).flatMap((id) => SHOP_CATALOG.soils.filter((soil) => soil.id === id).map((soil) => textOf(soil.name, this.language)));
    return names.join(', ');
  }

  public groupNames(item: ShopItem): string {
    return (item.groups ?? []).map((group) => this.categoryLabel(group)).join(', ');
  }

  public rating(n: number | undefined): string {
    const stars = Math.max(0, Math.min(5, n ?? 0));
    return '●'.repeat(stars) + '○'.repeat(5 - stars);
  }

  public draftQty(item: ShopItem): number {
    return Math.min(this._draft()[item.key] ?? 1, Math.max(1, this.shop.maxQty(item) - this.shop.qtyInCart(item.key)));
  }

  public stepDraft(item: ShopItem, step: number): void {
    const room = Math.max(1, this.shop.maxQty(item) - this.shop.qtyInCart(item.key));
    const next = Math.max(1, Math.min(room, this.draftQty(item) + step));
    this._draft.update((draft) => ({ ...draft, [item.key]: next }));
  }

  /** Whether a card can still take more into the cart. */
  public canAdd(item: ShopItem): boolean {
    return !item.locked && this.shop.maxQty(item) - this.shop.qtyInCart(item.key) > 0;
  }

  public add(item: ShopItem): void {
    const name = this.nameOf(item);
    const added = this.shop.add(item, this.draftQty(item));
    this._draft.update((draft) => ({ ...draft, [item.key]: 1 }));
    this._notify(added > 0 ? this.i18n.t('shop.msg.added', { name }) : this.i18n.t('shop.msg.limit', { name }), added === 0);
  }

  public stepLine(item: ShopItem, step: number): void {
    this.shop.setQty(item, this.shop.qtyInCart(item.key) + step);
  }

  public checkout(): void {
    const result = this.shop.checkout();
    if (result.ok) {
      this._notify(this.i18n.t('shop.msg.bought', { count: result.count, total: this._totalText(result.totals) }), false);
    } else {
      this._notify(this._errorText(result.error), true);
    }
  }

  public totalText(): string {
    return this._totalText(this.shop.totals());
  }

  public unlockText(item: ShopItem): string {
    return this.i18n.t('shop.locked', { level: item.unlockLevel ?? 0 });
  }

  public itemId(tab: ShopTab, id: string): string {
    return tab === 'fertilizer' ? fertilizerItemId(id) : pesticideItemId(id);
  }

  private _totalText(totals: { silver: number; gold: number }): string {
    const parts = (['silver', 'gold'] as const).filter((c) => totals[c] > 0).map((c) => this.money(totals[c], c));
    return parts.join(' + ') || this.money(0, 'silver');
  }

  private _errorText(error: CheckoutError): string {
    switch (error.code) {
      case 'empty':
        return this.i18n.t('shop.err.empty');
      case 'locked':
        return this.i18n.t('shop.err.locked', { names: error.names.join(', ') });
      case 'land':
        return this.i18n.t('shop.err.land', { left: error.left });
      case 'short': {
        const parts = (['silver', 'gold'] as const).filter((c) => error[c] > 0).map((c) => this.money(error[c], c));
        return this.i18n.t('shop.err.short', { amount: parts.join(' + ') });
      }
    }
  }

  private _notify(text: string, error: boolean): void {
    this.toast.set({ id: ++this._toastId, text, error });
    const id = this._toastId;
    this._timers.push(setTimeout(() => this.toast()?.id === id && this.toast.set(null), TOAST_MS));
  }

  private _show(): void {
    this._returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.closing.set(false);
    this.shown.set(true);
    this._focusSoon('[role="tab"][aria-selected="true"]');
  }

  private _hide(): void {
    if (!this.shown()) return;
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finish = (): void => {
      this.shown.set(false);
      this.closing.set(false);
      this.toast.set(null);
      // The Store button is what opened it, and is usually what had focus.
      this._returnFocus?.focus?.();
      this._returnFocus = null;
    };
    if (reduced) return finish();
    this.closing.set(true);
    this._timers.push(setTimeout(finish, CLOSE_MS));
  }

  private _focusSoon(selector: string): void {
    this._timers.push(setTimeout(() => this._dialog?.nativeElement.querySelector<HTMLElement>(selector)?.focus(), 0));
  }

  private _trapTab(event: KeyboardEvent): void {
    const root = this._dialog?.nativeElement;
    if (!root) return;
    const focusable = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !root.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !root.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }
}
